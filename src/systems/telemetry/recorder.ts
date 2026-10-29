import type { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import type { Vec3 } from '@core/types';
import type { Counts, Decisions, LootRecord, RunRecord, SessionRecord, TimelineEntry } from './schema';

/** A smash this soon after a dash ends still counts as a dash-smash (dash strikes end the dash). */
export const DASH_GRACE_MS = 250;
export const TIMELINE_LIMIT = 400;
export const ROOM_VISIT_LIMIT = 300;
/** Per-step movement above this is a teleport (room entry, respawn), not walking. */
const TELEPORT_M = 1;

/** Live game state the recorder samples. Kept narrow so tests can fake it. */
export interface RecorderView {
	pouch(): number;
	/** PlayerHandle.dashing. */
	dashing(): boolean;
	/** Whether the room the heir is in has a bank interactable. */
	bankHere(): boolean;
	/** Whether the move stick or keys are held right now. */
	moving(): boolean;
	/** Enemy kind for an id still registered, if any. */
	enemyKind(id: string): string | undefined;
}

export interface Clock {
	/** Monotonic ms (performance.now). */
	now(): number;
	iso(): string;
}

export interface SessionInfo {
	sessionId: string;
	kingdomId: string;
	seed: number;
}

type PauseReason = 'menu' | 'hidden';

/** Events written to the run timeline, with an optional short detail. */
const TIMELINE: { [K in keyof GameEvents]?: (p: GameEvents[K]) => { roomId?: string; detail?: string | number } } = {
	'generation:started': (p) => ({ detail: p.changedRooms.join(',') }),
	'intro:finished': () => ({}),
	'room:entered': (p) => ({ roomId: p.roomId, detail: p.stateId }),
	'breakable:smashed': (p) => ({ roomId: p.roomId, detail: p.kind }),
	'wall:broken': (p) => ({ roomId: p.roomId }),
	'chest:opened': (p) => ({ roomId: p.roomId, detail: p.kind }),
	'enemy:died': (p) => ({ roomId: p.roomId, detail: p.kind }),
	'player:damaged': (p) => ({ detail: p.hearts }),
	'player:died': (p) => ({ roomId: p.roomId, detail: p.sourceId }),
	'loot:banked': (p) => ({ detail: p.amount }),
	'relic:dropped': (p) => ({ roomId: p.roomId, detail: p.coins }),
	'relic:recovered': (p) => ({ roomId: p.roomId, detail: p.coins }),
	'item:granted': (p) => ({ detail: p.itemId }),
	'note:shown': () => ({}),
	'run:continue': (p) => ({ detail: p.generation }),
	'game:paused': () => ({}),
	'game:resumed': () => ({}),
	'run:ended': (p) => ({ detail: p.cause }),
};

function emptyCounts(): Counts {
	return {
		smashes: 0,
		dashSmashes: 0,
		smashesByKind: {},
		kills: 0,
		killsByKind: {},
		dashes: 0,
		attacks: 0,
		interacts: 0,
		hitsTaken: 0,
		heartsLost: 0,
		chestsOpened: 0,
		wallsBroken: 0,
		inheritedChestOpened: false,
		itemsGranted: [],
		notesShown: 0,
	};
}

function emptyLoot(): LootRecord {
	return { picked: 0, banked: 0, bankVisits: 0, carriedAtEnd: 0, lostToRelic: 0, spilled: 0, relicsRecovered: [] };
}

function emptyDecisions(): Decisions {
	return { banked: 0, pushedOn: 0, returnedWithCoins: 0 };
}

const bump = (map: Record<string, number>, key: string) => {
	map[key] = (map[key] ?? 0) + 1;
};

const round = (n: number) => Math.round(n);

/**
 * Turns bus events into one SessionRecord. Pure apart from the injected clock
 * and view, so it is unit-tested without a game. Times are active ms: wall
 * time minus pause-menu and hidden-tab time.
 */
export class TelemetryRecorder {
	readonly session: SessionRecord;
	/** Set on every change; the system clears it after saving. */
	dirty = true;

	private run: RunRecord | null = null;
	private runStartActive = 0;
	private runStartPaused = 0;
	private sessionStartMs: number;
	private pausedTotal = 0;
	private pauses = new Set<PauseReason>();
	private pausedSince = 0;
	private dashing = false;
	private dashEndedAt = -Infinity;
	private lastDeathActive: number | null = null;
	private pendingChanged: string[] = [];
	private enemyKinds = new Map<string, string>();
	private lastPos: Vec3 | null = null;
	private visitBankChecked = true;
	private offs: (() => void)[] = [];

	constructor(
		bus: EventBus<GameEvents>,
		private view: RecorderView,
		private clock: Clock,
		info: SessionInfo,
	) {
		this.sessionStartMs = clock.now();
		const iso = clock.iso();
		this.session = { ...info, startedAt: iso, lastActiveAt: iso, activeMs: 0, pausedMs: 0, runs: [] };
		this.subscribe(bus);
	}

	/** Active ms since the session started. */
	activeNow(): number {
		return this.clock.now() - this.sessionStartMs - this.pausedNow();
	}

	private pausedNow(): number {
		return this.pausedTotal + (this.pauses.size > 0 ? this.clock.now() - this.pausedSince : 0);
	}

	private msIntoRun(): number {
		return round(this.activeNow() - this.runStartActive);
	}

	pause(reason: PauseReason): void {
		if (this.pauses.size === 0) this.pausedSince = this.clock.now();
		this.pauses.add(reason);
	}

	resume(reason: PauseReason): void {
		if (!this.pauses.delete(reason) || this.pauses.size > 0) return;
		this.pausedTotal += this.clock.now() - this.pausedSince;
	}

	/** Called every fixed step with the heir's feet position (null when there is no heir). */
	step(position: Vec3 | null): void {
		const run = this.run;
		if (!run || run.endedAt) return;
		if (position) {
			if (this.lastPos) {
				const d = Math.hypot(position.x - this.lastPos.x, position.z - this.lastPos.z);
				if (d < TELEPORT_M) run.distanceM += d;
			}
			this.lastPos = { x: position.x, y: position.y, z: position.z };
		}
		if (run.firstInputMs === null && this.view.moving()) this.markInput();
		// The bank interactable is registered after room:entered, so check on the first step inside.
		if (!this.visitBankChecked) {
			this.visitBankChecked = true;
			const visit = run.rooms[run.rooms.length - 1];
			if (visit && visit.pouchOnEntry > 0 && this.view.bankHere()) {
				run.decisions.returnedWithCoins++;
				this.dirty = true;
			}
		}
	}

	/** Refresh the live totals. Call before saving or reporting. */
	touch(): void {
		this.session.lastActiveAt = this.clock.iso();
		this.session.activeMs = round(this.activeNow());
		this.session.pausedMs = round(this.pausedNow());
		const run = this.run;
		if (run && !run.endedAt) {
			run.activeMs = this.msIntoRun();
			run.pausedMs = round(this.pausedNow() - this.runStartPaused);
		}
	}

	/** The tab is closing: close the open run as abandoned. */
	abandon(): void {
		const run = this.run;
		if (!run || run.endedAt) return;
		this.touch();
		run.cause = 'quit';
		run.abandoned = true;
		run.endedAt = this.clock.iso();
		run.loot.carriedAtEnd = run.death ? run.death.coinsCarried : this.view.pouch();
		this.closeVisit();
		this.dirty = true;
	}

	dispose(): void {
		for (const off of this.offs) off();
		this.offs = [];
	}

	private markInput(): void {
		const run = this.run;
		if (!run || run.firstInputMs !== null) return;
		run.firstInputMs = this.msIntoRun();
		if (this.lastDeathActive !== null) run.sincePreviousDeathToInputMs = round(this.activeNow() - this.lastDeathActive);
		this.log('input:first');
		this.dirty = true;
	}

	private log(type: string, extra: { roomId?: string; detail?: string | number } = {}): void {
		const run = this.run;
		if (!run || run.timeline.length >= TIMELINE_LIMIT) return;
		const entry: TimelineEntry = { ms: this.msIntoRun(), type };
		if (extra.roomId !== undefined) entry.roomId = extra.roomId;
		if (extra.detail !== undefined && extra.detail !== '') entry.detail = extra.detail;
		run.timeline.push(entry);
	}

	private closeVisit(): void {
		const visit = this.run?.rooms[this.run.rooms.length - 1];
		if (visit && visit.durationMs === null) visit.durationMs = this.msIntoRun() - visit.enteredMs;
	}

	private inDash(): boolean {
		return this.dashing || this.view.dashing() || this.activeNow() - this.dashEndedAt <= DASH_GRACE_MS;
	}

	private killer(sourceId: string): string {
		const id = sourceId.split('#')[0] ?? sourceId;
		return this.enemyKinds.get(id) ?? this.view.enemyKind(id) ?? sourceId;
	}

	private subscribe(bus: EventBus<GameEvents>): void {
		const on = <K extends keyof GameEvents>(type: K, fn: (p: GameEvents[K], run: RunRecord) => void) => {
			this.offs.push(
				bus.on(type, (p) => {
					const run = this.run;
					if (!run) return;
					fn(p, run);
					this.dirty = true;
				}),
			);
		};

		this.offs.push(
			bus.on('generation:started', ({ changedRooms }) => {
				this.pendingChanged = [...changedRooms];
			}),
			bus.on('run:started', ({ runId, generation, heirName }) => {
				if (this.run && !this.run.endedAt) this.abandon();
				this.runStartActive = this.activeNow();
				this.runStartPaused = this.pausedNow();
				this.dashing = false;
				this.dashEndedAt = -Infinity;
				this.lastPos = null;
				this.visitBankChecked = true;
				const run: RunRecord = {
					runId,
					sessionRun: this.session.runs.length + 1,
					generation,
					heir: heirName,
					startedAt: this.clock.iso(),
					endedAt: null,
					activeMs: 0,
					pausedMs: 0,
					gameMs: null,
					cause: null,
					abandoned: false,
					continued: null,
					deathToContinueMs: null,
					introMs: null,
					firstInputMs: null,
					sincePreviousDeathMs: this.lastDeathActive === null ? null : round(this.runStartActive - this.lastDeathActive),
					sincePreviousDeathToInputMs: null,
					death: null,
					loot: emptyLoot(),
					counts: emptyCounts(),
					rooms: [],
					changedRooms: this.pendingChanged,
					changedRoomsEntered: [],
					decisions: emptyDecisions(),
					distanceM: 0,
					timeline: [],
				};
				this.pendingChanged = [];
				this.session.runs.push(run);
				this.run = run;
				this.log('run:started', { detail: generation });
				this.dirty = true;
			}),
			bus.on('run:continue', () => {
				// The latest death still waiting, even if a run:started raced ahead of the prompt.
				const dead = [...this.session.runs].reverse().find((r) => r.continued !== null);
				if (!dead || dead.continued || this.lastDeathActive === null) return;
				dead.continued = true;
				dead.deathToContinueMs = round(this.activeNow() - this.lastDeathActive);
				this.dirty = true;
			}),
			bus.on('enemy:spawned', ({ id, kind }) => {
				this.enemyKinds.set(id, kind);
			}),
			bus.on('game:paused', () => this.pause('menu')),
			bus.on('game:resumed', () => this.resume('menu')),
		);

		// Timeline first, so entries keep event order.
		for (const type of Object.keys(TIMELINE) as (keyof GameEvents)[]) {
			const detail = TIMELINE[type] as (p: unknown) => { roomId?: string; detail?: string | number };
			on(type, (p) => this.log(type, detail(p)));
		}

		on('intro:finished', (_p, run) => {
			if (run.introMs === null) run.introMs = this.msIntoRun();
		});
		on('room:entered', ({ roomId, stateId }, run) => {
			this.closeVisit();
			const enteredMs = this.msIntoRun();
			if (run.rooms.length < ROOM_VISIT_LIMIT) {
				run.rooms.push({ roomId, stateId, changed: stateId !== 'base', enteredMs, durationMs: null, pouchOnEntry: this.view.pouch() });
			}
			this.visitBankChecked = false;
			if (run.changedRooms.includes(roomId) && !run.changedRoomsEntered.some((r) => r.roomId === roomId)) {
				run.changedRoomsEntered.push({ roomId, msIntoRun: enteredMs });
			}
		});
		on('room:exited', (_p, run) => {
			if (run.endedAt || run.death) return;
			if (this.view.pouch() > 0 && this.view.bankHere()) run.decisions.pushedOn++;
			this.closeVisit();
		});
		on('player:dash', (_p, run) => {
			this.dashing = true;
			run.counts.dashes++;
			this.markInput();
		});
		on('player:dash-ended', () => {
			this.dashing = false;
			this.dashEndedAt = this.activeNow();
		});
		on('player:attack', (_p, run) => {
			run.counts.attacks++;
			this.markInput();
		});
		on('player:interact', (_p, run) => {
			run.counts.interacts++;
			this.markInput();
		});
		on('breakable:smashed', ({ kind }, run) => {
			run.counts.smashes++;
			bump(run.counts.smashesByKind, kind);
			if (this.inDash()) {
				run.counts.dashSmashes++;
				this.log('dash-smash', { detail: kind });
			}
		});
		on('wall:broken', (_p, run) => {
			run.counts.wallsBroken++;
		});
		on('chest:opened', ({ kind }, run) => {
			run.counts.chestsOpened++;
			if (kind === 'inherited') run.counts.inheritedChestOpened = true;
		});
		on('enemy:died', ({ kind }, run) => {
			run.counts.kills++;
			bump(run.counts.killsByKind, kind);
		});
		on('player:damaged', ({ amount }, run) => {
			run.counts.hitsTaken++;
			run.counts.heartsLost += amount;
		});
		on('item:granted', ({ itemId }, run) => {
			run.counts.itemsGranted.push(itemId);
		});
		on('note:shown', (_p, run) => {
			run.counts.notesShown++;
		});
		on('loot:picked', ({ value }, run) => {
			run.loot.picked += value;
		});
		on('loot:dropped', ({ value, sourceId }, run) => {
			if (sourceId === 'pouch') run.loot.spilled += value;
		});
		on('loot:banked', ({ amount }, run) => {
			run.loot.banked += amount;
			run.loot.bankVisits++;
			run.decisions.banked++;
		});
		on('relic:dropped', ({ coins }, run) => {
			run.loot.lostToRelic += coins;
		});
		on('relic:recovered', ({ relicId, coins, fromGeneration, roomId }, run) => {
			run.loot.relicsRecovered.push({ relicId, coins, fromGeneration, roomId });
		});
		// Telemetry is listed before loot/, so the pouch is still full here.
		on('player:died', ({ roomId, position, sourceId }, run) => {
			if (run.death) return;
			run.death = { roomId, position: { ...position }, msIntoRun: this.msIntoRun(), sourceId, killer: this.killer(sourceId), coinsCarried: this.view.pouch() };
			this.lastDeathActive = this.activeNow();
			run.continued = false;
			this.closeVisit();
		});
		on('run:ended', ({ cause, durationMs }, run) => {
			if (run.endedAt) return;
			this.touch();
			run.cause = cause;
			run.gameMs = durationMs;
			run.endedAt = this.clock.iso();
			run.loot.carriedAtEnd = run.death ? run.death.coinsCarried : this.view.pouch();
			this.closeVisit();
		});
	}
}

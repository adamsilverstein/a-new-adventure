import type { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import type { Vec3 } from '@core/types';
import { QUALITY_LEVELS } from '@core/quality';
import type { Counts, Decisions, GuardianFight, GuardianRecord, GuardianResult, LootRecord, MagicRecord, RiverRecord, RiverRoute, RunRecord, SessionRecord, StoryRecord, TimelineEntry, TrollMove } from './schema';

/** A smash this soon after a dash ends still counts as a dash-smash (dash strikes end the dash). */
export const DASH_GRACE_MS = 250;
export const TIMELINE_LIMIT = 400;
export const ROOM_VISIT_LIMIT = 300;
/** Per-step movement above this is a teleport (room entry, respawn), not walking. */
const TELEPORT_M = 1;
/** Prize chests (#116) are chest props whose id starts with this. */
export const PRIZE_PREFIX = 'prize-';

/** A heir this close to a tell's icon has looked at it (#74). */
export const TELL_LOOK_M = 6;
/**
 * A door tell only counts as seen before entering if the heir was in range this
 * long before walking through: every walk to a door passes its icon, so a
 * straight walk-in (under a second at run speed) doesn't count. Board arms stand
 * away from the doors, so they count at once.
 */
export const TELL_LEAD_MS = 1500;

/** pouch:spend's `reason` for a guardian's toll (guardian/). */
const TOLL_REASON = 'toll';
/** combat/ resolves a returned bolt with this attacker id prefix (see `deflect:attack`). */
const DEFLECT_PREFIX = 'deflect:';

/**
 * guardian/'s sound cues for the troll's moves: the only place the bus says which
 * move it is. A wind-up cue names the move behind the next hit; `troll-slam` is the
 * club landing and `troll-stuck` a slam that missed.
 */
export const TROLL_WINDUPS: Record<string, TrollMove> = { 'troll-heave': 'slam', 'troll-grunt': 'lob', 'troll-snort': 'sweep' };
/** The club came down, and the club stuck in the deck. */
export const TROLL_SLAM_CUE = 'troll-slam';
export const TROLL_STUCK_CUE = 'troll-stuck';

/** A room with this many doors is a fork: leaving it by any door but the one the heir came in by is a route pick (#16). */
export const FORK_DOORS = 3;

/** A tell in the heir's room for the changed room behind a door: the icon over the door, or an arm of the village tell board. */
export interface TellSpot {
	roomId: string;
	via: 'door' | 'board';
	x: number;
	z: number;
}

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
	/** Rooms that changed for `generation`, from the save: the fallback when a reload skipped generation:started. */
	changedRooms(generation: number): string[];
	/** Tells in the room the heir is in now. */
	tells(): TellSpot[];
	/** How many doors a room has. */
	doorCount(roomId: string): number;
	/** The heir's hearts now. */
	hearts(): { hearts: number; max: number };
	/** Which way across the river a room is on, if any. */
	route(roomId: string): RiverRoute | null;
	/** Perched casters a room's state posts. */
	perchedCasters(roomId: string, stateId: string): number;
	/** The river's turn at `generation`'s handoff, from the save: the fallback when a reload skipped region:event. */
	riverTurn(generation: number): { kind: string; rooms: string[] } | null;
	/** The kingdom's danger level now. */
	danger(): number;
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
	/** The screen's `devicePixelRatio`, for reading the quality levels (#460). */
	devicePixelRatio?: number;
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
	'guardian:encountered': (p) => ({ roomId: p.roomId, detail: p.disposition }),
	'guardian:yielded': (p) => ({ roomId: p.roomId }),
	'guardian:resolved': (p) => ({ roomId: p.roomId, detail: p.outcome }),
	'seal:broken': (p) => ({ roomId: p.roomId, detail: p.outcome }),
	'stash:opened': (p) => ({ roomId: p.roomId, detail: p.itemId }),
	'npc:talked': (p) => ({ roomId: p.roomId, detail: p.npcId }),
	'guardian:toll': (p) => ({ roomId: p.roomId, detail: p.coins }),
	'waystone:travel': (p) => ({ detail: `${p.from}>${p.to}` }),
	'projectile:deflected': () => ({}),
	'storylet:fired': (p) => ({ roomId: p.roomId ?? undefined, detail: p.storyletId }),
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
		hitsByKind: {},
		swarmHits: 0,
		swarmCritterKills: 0,
	};
}

function emptyMagic(): MagicRecord {
	return { casts: 0, castsRefused: 0, spellBursts: 0, spellKills: 0, spellSmashes: 0, finds: [], findsBySource: {} };
}

function emptyStory(): StoryRecord {
	return { barks: {}, npcTalks: 0, talksByNpc: {}, npcReplies: 0, storylets: 0 };
}

function emptyGuardian(): GuardianRecord {
	return { attempts: 0, encounters: [], yielded: 0, outcomes: [], sealBroken: false, fights: [], tolls: [], tollsRefused: [], results: {} };
}

export function emptyRiver(): RiverRecord {
	return { route: [], turn: null, waystonesLit: [], waystoneUses: [], deflects: { swatted: 0, returned: 0, landed: 0 }, perchedRooms: 0, firstPerchedMs: null };
}

function findLast<T>(list: readonly T[], match: (item: T) => boolean): T | undefined {
	for (let i = list.length - 1; i >= 0; i--) if (match(list[i]!)) return list[i];
	return undefined;
}

/** How each guardian this heir met ended: guardian/'s outcome, else `died` in its room, else `fled`. */
export function guardianResults(run: RunRecord): Record<string, GuardianResult> {
	const results: Record<string, GuardianResult> = {};
	for (const met of run.guardian.encounters) {
		const outcome = findLast(run.guardian.outcomes, (o) => o.guardianId === met.guardianId)?.outcome as GuardianResult | undefined;
		results[met.guardianId] = outcome ?? (run.death && met.roomId !== null && run.death.roomId === met.roomId ? 'died' : 'fled');
	}
	return results;
}

/**
 * Fill M2 and M3a fields missing from a run recorded by an older build
 * (telemetry v1 or v2), so reports read every run the same way.
 */
export function normalizeRun(run: RunRecord): RunRecord {
	const r = run as Partial<RunRecord> & RunRecord;
	r.danger ??= null;
	r.counts = { ...emptyCounts(), ...r.counts };
	r.magic ??= emptyMagic();
	r.prizeChests ??= [];
	r.prizesInChangedRooms ??= 0;
	r.story = { ...emptyStory(), ...r.story };
	r.guardian = { ...emptyGuardian(), ...r.guardian };
	r.guardian.encounters = r.guardian.encounters.map((e) => ({ ...e, roomId: e.roomId ?? null, pouch: e.pouch ?? null }));
	r.river = { ...emptyRiver(), ...r.river };
	r.decisions = { ...emptyDecisions(), ...r.decisions };
	r.tellsSeen = (r.tellsSeen ?? []).map((t) => ({ ...t, via: t.via ?? 'door' }));
	r.changedRoomsEntered = (r.changedRoomsEntered ?? []).map((e) => ({ ...e, sawTell: e.sawTell ?? false }));
	for (const visit of r.rooms ?? []) visit.hitsTaken ??= 0;
	return r;
}

function emptyLoot(): LootRecord {
	return { picked: 0, banked: 0, bankVisits: 0, carriedAtEnd: 0, lostToRelic: 0, spilled: 0, relicsRecovered: [] };
}

function emptyDecisions(): Decisions {
	return { banked: 0, pushedOn: 0, returnedWithCoins: 0, routePicks: 0, routes: [], fightsSkipped: 0, skipped: [] };
}

const bump = (map: Record<string, number>, key: string) => {
	map[key] = (map[key] ?? 0) + 1;
};

const round = (n: number) => Math.round(n);

/** enemies/ names each swarm critter `<roomId>:<spawnId>.<n>`; the group is the spawn. */
export const swarmGroup = (id: string): string => id.replace(/\.\d+$/, '');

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
	/** Active ms when the latest generation card showed, until it finished. */
	private cardShownActive: number | null = null;
	/** A card that finished before its heir's run started: after a death it shows before the Continue prompt. */
	private pendingIntro: { generation: number; ms: number } | null = null;
	private enemyKinds = new Map<string, string>();
	private lastPos: Vec3 | null = null;
	private visitBankChecked = true;
	/** Tells in the current room, read on the first step inside (world/ builds them on room:entered). */
	private tellSpots: TellSpot[] | null = null;
	/** A Cast press that magic/ hasn't answered with spell:cast yet; still set on the next step means refused. */
	private castPending = false;
	/** Recent spell burst ids, to credit combat:hit to a spell. */
	private spellIds = new Set<string>();
	/** Whether each damageable's latest hit came from a spell. */
	private lastHitBySpell = new Map<string, boolean>();
	private roomId: string | null = null;
	/** Live critters per swarm (spawn group id), from enemy:spawned. */
	private swarmAlive = new Map<string, Set<string>>();
	/** Enemies alive in the current room (swarms by group), from enemy:spawned since room:entered. */
	private roomAlive = new Set<string>();
	/** Guardians by body id (`roomId:guardianId`): guardian/ spawns them as enemies, but spare-or-slay is its own choice. */
	private guardianIds = new Map<string, { guardianId: string; roomId: string }>();
	/** The fight going on now, if any. */
	private fight: GuardianFight | null = null;
	/** The troll's latest wind-up: the move behind its next hit. */
	private trollMove: TrollMove | null = null;
	/** What the heir pressed interact on this step: an `npc:talked` for that prompt is a talk they started. */
	private talkTarget: string | null = null;
	/** The river's turn announced for the heir about to start. */
	private pendingTurn: { kind: string; rooms: string[] } | null = null;
	/** Returned bolts already counted as landed (one burst can report several hits). */
	private deflectHits = new Set<string>();
	/** Rooms with a perched caster this heir has already entered. */
	private perchedSeen = new Set<string>();
	/** The room the heir came into the current room from: leaving back there isn't a route pick. */
	private cameFrom: string | null = null;
	/** The heir just left a fork room by a fresh door; the next room:entered says where to. */
	private leftFork: string | null = null;
	private offs: (() => void)[] = [];

	constructor(
		bus: EventBus<GameEvents>,
		private view: RecorderView,
		private clock: Clock,
		info: SessionInfo,
	) {
		this.sessionStartMs = clock.now();
		const iso = clock.iso();
		const { devicePixelRatio = 1, ...ids } = info;
		const full = QUALITY_LEVELS[0]!;
		this.session = {
			...ids,
			startedAt: iso,
			lastActiveAt: iso,
			activeMs: 0,
			pausedMs: 0,
			runs: [],
			// Every page starts at full quality; quality:changed moves it.
			quality: { devicePixelRatio, level: 0, pixelRatio: Math.min(devicePixelRatio, full.maxPixelRatio), shadows: full.shadows, changes: [] },
			musicFailures: [],
		};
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
		this.talkTarget = null;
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
		if (this.castPending) {
			this.castPending = false;
			run.magic.castsRefused++;
			this.dirty = true;
		}
		if (position) this.lookForTells(run, position);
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
		// The tab closed mid-fight: nobody fled, so the fight stays open and the run gets no results.
		this.fight = null;
		this.dirty = true;
	}

	dispose(): void {
		for (const off of this.offs) off();
		this.offs = [];
	}

	private lookForTells(run: RunRecord, position: Vec3): void {
		this.tellSpots ??= this.view.tells();
		for (const tell of this.tellSpots) {
			if (run.tellsSeen.some((t) => t.roomId === tell.roomId && t.via === tell.via)) continue;
			if (Math.hypot(tell.x - position.x, tell.z - position.z) > TELL_LOOK_M) continue;
			run.tellsSeen.push({ roomId: tell.roomId, via: tell.via, fromRoomId: this.roomId ?? '', msIntoRun: this.msIntoRun() });
			this.log('tell:seen', { roomId: tell.roomId });
			this.dirty = true;
		}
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
		if (this.run?.danger) this.run.danger.end = this.view.danger();
	}

	/** The open fight with this guardian body, started now if there is none. Null once the guardian is resolved. */
	private fightWith(run: RunRecord, bodyId: string): GuardianFight | null {
		const g = this.guardianIds.get(bodyId);
		if (!g || run.endedAt) return null;
		if (this.fight?.guardianId === g.guardianId) return this.fight;
		if (run.guardian.outcomes.some((o) => o.guardianId === g.guardianId)) return null;
		this.endFight('fled');
		const fight: GuardianFight = {
			guardianId: g.guardianId,
			roomId: g.roomId,
			startedMs: this.msIntoRun(),
			kneelMs: null,
			end: null,
			moves: { slam: 0, stuck: 0, lob: 0, sweep: 0 },
			landed: { slam: 0, lob: 0, sweep: 0 },
			hitsTaken: 0,
			heartsLost: 0,
			blows: 0,
			heartsAtKneel: null,
			maxHearts: this.view.hearts().max,
		};
		run.guardian.fights.push(fight);
		this.fight = fight;
		this.trollMove = null;
		this.log('fight:started', { roomId: g.roomId, detail: g.guardianId });
		this.dirty = true;
		return fight;
	}

	private endFight(end: GuardianResult): void {
		if (!this.fight) return;
		this.fight.end = end;
		this.fight = null;
		this.trollMove = null;
		this.dirty = true;
	}

	private inDash(): boolean {
		return this.dashing || this.view.dashing() || this.activeNow() - this.dashEndedAt <= DASH_GRACE_MS;
	}

	/** The kind behind a source id. A payload may come without one (a test emitting by hand): `unknown`. */
	private killer(sourceId: string | undefined): string {
		if (!sourceId) return 'unknown';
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
			// The quality step (#460), with or without a run going: where each device settles for #431.
			// The music's code failing to load (#485): a session that went on without music shows in the export.
			bus.on('audio:music-failed', ({ attempt, final, message }) => {
				(this.session.musicFailures ??= []).push({ msIntoSession: round(this.activeNow()), attempt, final, message: message.slice(0, 200) });
				this.dirty = true;
			}),
			bus.on('quality:changed', ({ level, pixelRatio, shadows, frameMs }) => {
				const quality = this.session.quality!;
				const run = this.run && !this.run.endedAt ? this.run.sessionRun : null;
				quality.changes.push({ msIntoSession: round(this.activeNow()), sessionRun: run, level, pixelRatio, shadows, frameMs: frameMs === null ? null : Math.round(frameMs * 10) / 10 });
				Object.assign(quality, { level, pixelRatio, shadows });
				this.dirty = true;
			}),
			bus.on('generation:started', ({ changedRooms }) => {
				this.pendingChanged = [...changedRooms];
				this.pendingTurn = null;
				this.cardShownActive = this.activeNow();
				this.pendingIntro = null;
			}),
			// After generation:started and before the heir's run:started, so it waits for that run.
			bus.on('region:event', ({ area, kind, rooms }) => {
				if (area === 'river') this.pendingTurn = { kind, rooms: [...rooms] };
			}),
			bus.on('enemy:telegraph', ({ id }) => {
				if (this.run) this.fightWith(this.run, id);
			}),
			// Not through `on`: most cues are nothing to telemetry, and each would mark the record dirty.
			bus.on('fx:sound', ({ cue }) => {
				const fight = this.fight;
				if (!fight || fight.kneelMs !== null) return;
				const windup = TROLL_WINDUPS[cue];
				if (windup) {
					this.trollMove = windup;
					if (windup !== 'slam') fight.moves[windup]++;
				} else if (cue === TROLL_SLAM_CUE) fight.moves.slam++;
				else if (cue === TROLL_STUCK_CUE) fight.moves.stuck++;
				else return;
				this.dirty = true;
			}),
			bus.on('intro:finished', ({ generation }) => {
				if (this.cardShownActive === null) return;
				const ms = round(this.activeNow() - this.cardShownActive);
				this.cardShownActive = null;
				// skipIntro ends the card in the same instant it starts: no card was shown.
				if (ms <= 0) return;
				const run = this.run;
				if (run && !run.endedAt && run.generation === generation) {
					if (run.introMs === null) run.introMs = ms;
					this.dirty = true;
				} else this.pendingIntro = { generation, ms };
			}),
			bus.on('run:started', ({ runId, generation, heirName }) => {
				if (this.run && !this.run.endedAt) this.abandon();
				this.runStartActive = this.activeNow();
				this.runStartPaused = this.pausedNow();
				this.dashing = false;
				this.dashEndedAt = -Infinity;
				this.lastPos = null;
				this.visitBankChecked = true;
				this.tellSpots = null;
				this.castPending = false;
				this.lastHitBySpell.clear();
				// enemies/ respawns every swarm at a new run, so groups start over.
				this.swarmAlive.clear();
				this.roomAlive.clear();
				this.cameFrom = null;
				this.leftFork = null;
				this.fight = null;
				this.trollMove = null;
				this.talkTarget = null;
				this.deflectHits.clear();
				this.perchedSeen.clear();
				const turn = this.pendingTurn ?? this.view.riverTurn(generation);
				this.pendingTurn = null;
				// A reload mid-generation skips generation:started; the save still says what changed.
				const changedRooms = this.pendingChanged.length ? this.pendingChanged : this.view.changedRooms(generation);
				const danger = this.view.danger();
				const run: RunRecord = {
					runId,
					sessionRun: this.session.runs.length + 1,
					generation,
					heir: heirName,
					danger: { start: danger, end: danger },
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
					home: { offeredMs: null, asked: 0, wentOn: 0, stayed: null, blowsTurned: 0 },
					loot: emptyLoot(),
					counts: emptyCounts(),
					rooms: [],
					changedRooms,
					changedRoomsEntered: [],
					tellsSeen: [],
					prizeChests: [],
					prizesInChangedRooms: 0,
					magic: emptyMagic(),
					story: emptyStory(),
					guardian: emptyGuardian(),
					river: { ...emptyRiver(), turn: turn ? { kind: turn.kind, rooms: [...turn.rooms], roomsEntered: [] } : null },
					decisions: emptyDecisions(),
					distanceM: 0,
					timeline: [],
				};
				this.pendingChanged = [];
				if (this.pendingIntro?.generation === generation) run.introMs = this.pendingIntro.ms;
				this.pendingIntro = null;
				this.session.runs.push(run);
				this.run = run;
				this.log('run:started', { detail: generation });
				if (turn) this.log('river:turn', { detail: turn.kind });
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
			bus.on('enemy:spawned', ({ id, kind, roomId }) => {
				this.enemyKinds.set(id, kind);
				if (this.run && roomId === this.roomId && !this.guardianIds.has(id)) this.roomAlive.add(kind === 'swarm' ? swarmGroup(id) : id);
				if (kind !== 'swarm') return;
				const group = swarmGroup(id);
				const alive = this.swarmAlive.get(group) ?? new Set<string>();
				alive.add(id);
				this.swarmAlive.set(group, alive);
			}),
			bus.on('game:paused', () => this.pause('menu')),
			bus.on('game:resumed', () => this.resume('menu')),
		);

		// Timeline first, so entries keep event order.
		for (const type of Object.keys(TIMELINE) as (keyof GameEvents)[]) {
			const detail = TIMELINE[type] as (p: unknown) => { roomId?: string; detail?: string | number };
			on(type, (p) => this.log(type, detail(p)));
		}

		on('room:entered', ({ roomId, stateId, fromRoomId }, run) => {
			this.closeVisit();
			if (this.leftFork !== null && fromRoomId === this.leftFork && roomId !== this.cameFrom) {
				run.decisions.routePicks++;
				run.decisions.routes.push({ roomId: fromRoomId, toRoomId: roomId, msIntoRun: this.msIntoRun() });
				this.log('route', { roomId: fromRoomId, detail: roomId });
			}
			this.leftFork = null;
			this.cameFrom = fromRoomId;
			this.roomAlive.clear();
			this.roomId = roomId;
			this.tellSpots = null;
			const enteredMs = this.msIntoRun();
			if (run.rooms.length < ROOM_VISIT_LIMIT) {
				run.rooms.push({ roomId, stateId, changed: stateId !== 'base', enteredMs, durationMs: null, pouchOnEntry: this.view.pouch(), hitsTaken: 0 });
			}
			this.visitBankChecked = false;
			if (run.changedRooms.includes(roomId) && !run.changedRoomsEntered.some((r) => r.roomId === roomId)) {
				const sawTell = run.tellsSeen.some((t) => t.roomId === roomId && (t.via === 'board' || enteredMs - t.msIntoRun >= TELL_LEAD_MS));
				run.changedRoomsEntered.push({ roomId, msIntoRun: enteredMs, sawTell });
			}
			const river = run.river;
			const route = this.view.route(roomId);
			if (route && !river.route.includes(route)) river.route.push(route);
			if (river.turn?.rooms.includes(roomId) && !river.turn.roomsEntered.includes(roomId)) river.turn.roomsEntered.push(roomId);
			if (!this.perchedSeen.has(roomId) && this.view.perchedCasters(roomId, stateId) > 0) {
				this.perchedSeen.add(roomId);
				river.perchedRooms++;
				river.firstPerchedMs ??= enteredMs;
			}
		});
		on('room:exited', ({ roomId }, run) => {
			if (run.endedAt || run.death) return;
			// Left with the guardian still up. Leaving a kneeling one spares it: guardian:resolved then says so.
			this.endFight('fled');
			if (this.view.pouch() > 0 && this.view.bankHere()) run.decisions.pushedOn++;
			if (this.roomAlive.size > 0) {
				run.decisions.fightsSkipped++;
				run.decisions.skipped.push({ roomId, enemiesLeft: this.roomAlive.size, msIntoRun: this.msIntoRun() });
				this.log('fight:skipped', { roomId, detail: this.roomAlive.size });
			}
			this.roomAlive.clear();
			if (this.view.doorCount(roomId) >= FORK_DOORS) this.leftFork = roomId;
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
		on('player:interact', ({ targetId }, run) => {
			this.talkTarget = targetId;
			run.counts.interacts++;
			this.markInput();
		});
		on('breakable:smashed', ({ id, kind }, run) => {
			run.counts.smashes++;
			if (this.lastHitBySpell.get(id)) run.magic.spellSmashes++;
			bump(run.counts.smashesByKind, kind);
			if (this.inDash()) {
				run.counts.dashSmashes++;
				this.log('dash-smash', { detail: kind });
			}
		});
		on('wall:broken', (_p, run) => {
			run.counts.wallsBroken++;
		});
		on('chest:opened', ({ chestId, kind, roomId }, run) => {
			run.counts.chestsOpened++;
			if (kind === 'inherited') run.counts.inheritedChestOpened = true;
			if ((kind === 'normal' || kind === 'hidden') && chestId.startsWith(PRIZE_PREFIX)) {
				const changedThisGeneration = run.changedRooms.includes(roomId);
				run.prizeChests.push({ chestId, roomId, msIntoRun: this.msIntoRun(), changedThisGeneration });
				if (changedThisGeneration) run.prizesInChangedRooms++;
				this.log('prize', { roomId, detail: chestId });
			}
		});
		on('enemy:died', ({ id, kind }, run) => {
			if (kind !== 'swarm') this.roomAlive.delete(id);
			if (kind === 'swarm') {
				// One swarm of eight is one kill for difficulty, like generation/'s deeds: count it when the last critter dies.
				run.counts.swarmCritterKills++;
				const alive = this.swarmAlive.get(swarmGroup(id));
				alive?.delete(id);
				if (alive && alive.size > 0) return;
				this.swarmAlive.delete(swarmGroup(id));
				this.roomAlive.delete(swarmGroup(id));
			}
			run.counts.kills++;
			bump(run.counts.killsByKind, kind);
			if (this.lastHitBySpell.get(id)) {
				run.magic.spellKills++;
				this.log('spell-kill', { detail: kind });
			}
		});
		on('player:damaged', ({ amount, sourceId }, run) => {
			run.counts.hitsTaken++;
			run.counts.heartsLost += amount;
			const kind = this.killer(sourceId);
			bump(run.counts.hitsByKind, kind);
			if (kind === 'swarm') run.counts.swarmHits++;
			const visit = run.rooms[run.rooms.length - 1];
			if (visit && visit.durationMs === null) visit.hitsTaken++;
			const fight = sourceId ? this.fightWith(run, sourceId.split('#')[0] ?? sourceId) : null;
			if (fight) {
				fight.hitsTaken++;
				fight.heartsLost += amount;
				if (this.trollMove) fight.landed[this.trollMove]++;
			}
		});
		on('item:granted', ({ itemId, source, stack }, run) => {
			run.counts.itemsGranted.push(itemId);
			run.magic.finds.push({ itemId, source, stack: stack ?? null, roomId: this.roomId, msIntoRun: this.msIntoRun() });
			bump(run.magic.findsBySource, source);
		});
		// Telemetry runs before magic/, so a fired cast's spell:cast arrives inside this same emit.
		on('player:cast', () => {
			this.castPending = true;
			this.markInput();
		});
		on('spell:cast', (_p, run) => {
			this.castPending = false;
			run.magic.casts++;
		});
		on('spell:attack', ({ id }, run) => {
			run.magic.spellBursts++;
			this.spellIds.add(id);
			if (this.spellIds.size > 50) this.spellIds.delete(this.spellIds.values().next().value!);
		});
		on('combat:hit', ({ attackerId, targetId, team }, run) => {
			this.lastHitBySpell.set(targetId, this.spellIds.has(attackerId));
			const fight = this.fightWith(run, targetId);
			if (fight) fight.blows++;
			if (team === 'enemy' && attackerId.startsWith(DEFLECT_PREFIX) && !this.deflectHits.has(attackerId)) {
				this.deflectHits.add(attackerId);
				run.river.deflects.landed++;
				this.log('deflect:landed', { detail: this.killer(targetId) });
			}
		});
		on('projectile:deflected', (_p, run) => {
			run.river.deflects.returned++;
		});
		on('projectile:swatted', (_p, run) => {
			run.river.deflects.swatted++;
		});
		on('waystone:lit', ({ waystoneId }, run) => {
			// world/ may light stones between heirs; those belong to nobody's run.
			if (run.endedAt) return;
			if (!run.river.waystonesLit.includes(waystoneId)) run.river.waystonesLit.push(waystoneId);
			this.log('waystone:lit', { detail: waystoneId });
		});
		on('waystone:travel', ({ from, to }, run) => {
			run.river.waystoneUses.push({ from, to, msIntoRun: this.msIntoRun() });
		});
		on('bark:show', ({ channel }, run) => {
			bump(run.story.barks, channel);
		});
		on('npc:talked', ({ npcId, roomId }, run) => {
			// story/ and guardian/ both name an NPC's Talk prompt `<roomId>:npc:<npcId>`. The troll also speaks unasked.
			if (this.talkTarget === `${roomId}:npc:${npcId}`) {
				this.talkTarget = null;
				run.story.npcTalks++;
				bump(run.story.talksByNpc, npcId);
			} else run.story.npcReplies++;
		});
		on('storylet:fired', (_p, run) => {
			run.story.storylets++;
		});
		on('guardian:encountered', ({ guardianId, roomId, disposition }, run) => {
			this.guardianIds.set(`${roomId}:${guardianId}`, { guardianId, roomId });
			run.guardian.attempts++;
			run.guardian.encounters.push({ guardianId, roomId, disposition, msIntoRun: this.msIntoRun(), pouch: this.view.pouch() });
		});
		on('guardian:yielded', ({ guardianId }, run) => {
			run.guardian.yielded++;
			const fight = this.fight;
			if (!fight || fight.guardianId !== guardianId || fight.kneelMs !== null) return;
			fight.kneelMs = this.msIntoRun() - fight.startedMs;
			fight.heartsAtKneel = this.view.hearts().hearts;
		});
		on('guardian:resolved', ({ guardianId, outcome }, run) => {
			run.guardian.outcomes.push({ guardianId, outcome, msIntoRun: this.msIntoRun() });
			if (this.fight?.guardianId === guardianId) return this.endFight(outcome);
			// Spared by walking out of the room: room:exited closed the fight as fled a moment ago.
			const last = findLast(run.guardian.fights, (f) => f.guardianId === guardianId);
			if (last && last.end === 'fled' && last.kneelMs !== null && outcome === 'spared') last.end = outcome;
		});
		on('guardian:toll', ({ guardianId, coins }, run) => {
			run.guardian.tolls.push({ guardianId, coins, msIntoRun: this.msIntoRun() });
		});
		on('pouch:refused', ({ coins, reason, pouch }, run) => {
			if (reason !== TOLL_REASON) return;
			run.guardian.tollsRefused.push({ coins, pouch, msIntoRun: this.msIntoRun() });
			this.log('toll:refused', { detail: pouch });
		});
		on('seal:broken', (_p, run) => {
			run.guardian.sealBroken = true;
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
			// The whole pile: told again when a late kill adds to it.
			run.loot.lostToRelic = coins;
		});
		on('relic:recovered', ({ relicId, coins, fromGeneration, roomId }, run) => {
			run.loot.relicsRecovered.push({ relicId, coins, fromGeneration, roomId });
		});
		// Telemetry is listed before loot/, so the pouch is still full here.
		on('player:died', (p: Partial<GameEvents['player:died']>, run) => {
			if (run.death) return;
			// Every field defaulted: a short payload still leaves a whole death record.
			const roomId = p.roomId ?? run.rooms[run.rooms.length - 1]?.roomId ?? 'unknown';
			run.death = { roomId, position: { x: 0, y: 0, z: 0, ...p.position }, msIntoRun: this.msIntoRun(), sourceId: p.sourceId ?? 'unknown', killer: this.killer(p.sourceId), coinsCarried: this.view.pouch() };
			this.lastDeathActive = this.activeNow();
			run.continued = false;
			this.closeVisit();
			this.endFight('died');
		});
		on('home:offered', (_, run) => {
			run.home!.offeredMs ??= this.msIntoRun();
		});
		on('home:asked', (_, run) => {
			run.home!.asked++;
		});
		on('home:answered', ({ stay }, run) => {
			if (!stay) return void run.home!.wentOn++;
			run.continued = false;
			this.lastDeathActive = this.activeNow();
			this.closeVisit();
		});
		// After the pouch is banked, so the coins are the ones the shield was made from.
		on('home:fire', ({ tier }, run) => {
			run.home!.stayed = { msIntoRun: this.msIntoRun(), coins: run.loot.banked, tier };
		});
		on('gift:blocked', (_, run) => {
			run.home!.blowsTurned++;
		});
		on('run:ended', ({ cause, durationMs }, run) => {
			if (run.endedAt) return;
			this.touch();
			run.cause = cause;
			run.gameMs = durationMs;
			run.endedAt = this.clock.iso();
			run.loot.carriedAtEnd = run.death ? run.death.coinsCarried : this.view.pouch();
			this.closeVisit();
			this.endFight('fled');
			run.guardian.results = guardianResults(run);
		});
	}
}

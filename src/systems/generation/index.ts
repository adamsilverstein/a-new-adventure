import type { GameContext, GameSystem } from '@core/context';
import { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { RoomId } from '@core/types';
import { ROOMS, changeableRooms } from '../world/rooms';
import { HEIRLOOM, STRINGS, heirNote } from './notes';
import { chooseChanges, emptyDeeds, heirNameFor, type RoomChange, type RoomDeeds } from './rules';

/** Seconds from death to the next heir's run. The 3 s generation card follows, well under the 10 s budget. */
export const HANDOFF_DELAY_S = 2;
/** Real seconds the inherited note stays on screen. */
const NOTE_SECONDS = 9;

/** The next heir, decided the moment the last one dies so a reload can't reroll it. */
interface Handoff {
	generation: number;
	heirName: string;
	changes: RoomChange[];
	note: { text: string; author: string };
	/** The fallen heir's run, so `run:ended` still fires if a reload lands mid-handoff. */
	ended: { runId: string; durationMs: number };
}

interface GenerationSlice {
	pending: Handoff | null;
	/** Changes made for each generation, for debugging and the future chronicle. */
	changes: Record<number, RoomChange[]>;
}

/**
 * generation/ (#7): run lifecycle and the heir handoff. Records what each heir
 * did per room, and on death decides the next heir, the rooms that remember
 * them and the note they leave in the inherited chest.
 */
export function createGenerationSystem(): GameSystem {
	let ctx: GameContext;
	let slice: GenerationSlice;
	let runSeq = 0;
	let runStartS = 0;
	let deeds: Record<RoomId, RoomDeeds> = {};
	let banked = 0;
	let handoffAt: number | null = null;
	let saveNextStep = false;
	let noteEl: HTMLDivElement | null = null;
	let noteUntil = 0;

	const deedsIn = (roomId: RoomId): RoomDeeds => (deeds[roomId] ??= emptyDeeds());

	function changedThisGeneration(): RoomId[] {
		const { rooms, generation } = ctx.kingdom.get();
		return Object.entries(rooms)
			.filter(([, r]) => r.changedInGeneration === generation && r.stateId !== 'base')
			.map(([id]) => id);
	}

	function startRun(): void {
		const save = ctx.kingdom.get();
		deeds = {};
		banked = 0;
		runStartS = ctx.time.elapsed;
		ctx.bus.emit('run:started', { runId: `g${save.generation}-r${++runSeq}`, generation: save.generation, heirName: save.heir.name });
	}

	/** The heir died: write history and decide the next heir now, apply it at the handoff. */
	function recordDeath(roomId: RoomId | null): void {
		const save = ctx.kingdom.get();
		if (roomId) deedsIn(roomId).died = true;
		for (const id of ctx.run.roomsVisited) deedsIn(id).visited = true;
		const generation = save.generation + 1;
		const changes = chooseChanges({
			rooms: ROOMS,
			records: save.rooms,
			deeds,
			generation,
			rng: new Rng(save.seed).fork(`generation:${generation}`),
		});
		slice.pending = {
			generation,
			heirName: heirNameFor(save.seed, generation),
			ended: { runId: ctx.run.runId, durationMs: Math.round((ctx.time.elapsed - runStartS) * 1000) },
			changes,
			note: { text: heirNote(ROOMS, roomId, changes), author: save.heir.name },
		};
		ctx.kingdom.update((s) => {
			s.history.push({ generation: s.generation, heirName: s.heir.name, cause: 'died', roomId, coinsBanked: banked, coinsLost: ctx.run.pouch });
		});
		// Save after loot/ has moved the pouch into a relic on this same event.
		saveNextStep = true;
		handoffAt = ctx.time.elapsed + HANDOFF_DELAY_S;
	}

	/** Make the pending heir current: new generation, changed rooms, refilled chest. */
	function applyHandoff(): Handoff | null {
		const next = slice.pending;
		if (!next) return null;
		ctx.bus.emit('run:ended', { ...next.ended, cause: 'died' });
		ctx.kingdom.update((s) => {
			s.generation = next.generation;
			s.heir = { name: next.heirName, generation: next.generation };
			s.inheritedChest = { itemId: HEIRLOOM, note: next.note, opened: false };
		});
		for (const { roomId, stateId } of next.changes) {
			const rec = ctx.kingdom.room(roomId);
			rec.stateId = stateId;
			rec.changedInGeneration = next.generation;
		}
		slice.changes[next.generation] = next.changes;
		slice.pending = null;
		ctx.kingdom.save();
		return next;
	}

	function beginGeneration(): void {
		const save = ctx.kingdom.get();
		ctx.bus.emit('generation:started', { generation: save.generation, heirName: save.heir.name, changedRooms: changedThisGeneration() });
		startRun();
	}

	function handoff(): void {
		handoffAt = null;
		applyHandoff();
		beginGeneration();
	}

	function openInheritedChest(): void {
		const chest = ctx.kingdom.get().inheritedChest;
		if (chest.opened) return;
		const { itemId, note } = chest;
		ctx.kingdom.update((s) => {
			s.inheritedChest.opened = true;
			// Found magic stays with the family (D11); player/ re-applies kingdom.items on run:started.
			if (itemId && !s.items.includes(itemId)) s.items.push(itemId);
		});
		ctx.kingdom.save();
		if (itemId) ctx.bus.emit('item:granted', { itemId, source: 'inherited-chest' });
		if (note) ctx.bus.emit('note:shown', note);
	}

	function showNote(text: string, author: string): void {
		if (!noteEl) return;
		noteEl.replaceChildren();
		const title = document.createElement('div');
		title.className = 'note-title';
		title.textContent = t('note.title', { author });
		title.style.cssText = 'font-style:italic;opacity:0.8;margin-bottom:0.4em';
		const body = document.createElement('div');
		body.textContent = text;
		noteEl.append(title, body);
		noteEl.style.display = 'block';
		noteUntil = performance.now() + NOTE_SECONDS * 1000;
	}

	return {
		id: 'generation',
		init(c) {
			ctx = c;
			registerStrings(STRINGS);
			slice = c.kingdom.slice<GenerationSlice>('generation', () => ({ pending: null, changes: {} }));
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice<GenerationSlice>('generation', () => ({ pending: null, changes: {} }));
				handoffAt = null;
			});

			c.bus.on('game:ready', () => {
				// A heir who died just before a reload still hands over; nothing rerolls.
				applyHandoff();
				const save = c.kingdom.get();
				if (save.generation === 1 && !save.inheritedChest.itemId && !save.inheritedChest.opened) {
					c.kingdom.update((s) => {
						s.inheritedChest = { itemId: HEIRLOOM, note: { text: t('note.founder'), author: t('note.founder.author') }, opened: false };
					});
				}
				beginGeneration();
			});

			// A cracked wall also reports wall:broken; count it once.
			c.bus.on('breakable:smashed', ({ roomId, kind }) => void (kind !== 'cracked-wall' && deedsIn(roomId).smashed++));
			c.bus.on('wall:broken', ({ roomId }) => void deedsIn(roomId).smashed++);
			c.bus.on('enemy:died', ({ roomId }) => void deedsIn(roomId).fought++);
			c.bus.on('room:entered', ({ roomId }) => void (deedsIn(roomId).visited = true));
			c.bus.on('loot:banked', ({ amount }) => void (banked += amount));
			c.bus.on('player:died', ({ roomId }) => {
				if (handoffAt === null) recordDeath(roomId || c.entities.currentRoomId);
			});
			c.bus.on('chest:opened', ({ kind }) => {
				if (kind === 'inherited') openInheritedChest();
			});
			c.bus.on('note:shown', ({ text, author }) => showNote(text, author));

			if (typeof document !== 'undefined') {
				noteEl = document.createElement('div');
				noteEl.id = 'inherited-note';
				noteEl.setAttribute('role', 'status');
				noteEl.style.cssText =
					'position:absolute;left:50%;bottom:12%;transform:translateX(-50%);max-width:min(32em,90vw);padding:0.8em 1.1em;' +
					'background:#f3e6c8;color:#3a2a14;border:2px solid #8a6a3a;border-radius:4px;font-family:Georgia,serif;' +
					'font-size:1.05em;line-height:1.4;box-shadow:0 4px 12px #0008;display:none;pointer-events:none';
				c.overlay.append(noteEl);
			}

			c.debug.action('nextGeneration', (() => {
				if (handoffAt === null) recordDeath(c.entities.currentRoomId);
				handoff();
			}) as never);
			c.debug.expose('generationChanges', () => slice.changes);
			c.debug.expose('pendingHeir', () => slice.pending);
			c.debug.expose('deeds', () => deeds);
			c.debug.expose('history', () => c.kingdom.get().history);
			c.debug.expose('changeableRooms', () => changeableRooms().map((r) => r.id));
		},
		update() {
			if (saveNextStep) {
				saveNextStep = false;
				ctx.kingdom.save();
			}
			if (handoffAt !== null && ctx.time.elapsed >= handoffAt) handoff();
		},
		frame() {
			if (noteUntil && performance.now() >= noteUntil) {
				noteUntil = 0;
				if (noteEl) noteEl.style.display = 'none';
			}
		},
		dispose() {
			noteEl?.remove();
		},
	};
}

import { dangerLevel } from '@core/danger';
import type { RunState } from '@core/entities';
import { lyingRelics, type KingdomSave } from '@core/kingdom';
import { t } from '@core/strings';
import type { RoomId } from '@core/types';
import type { RoomDef } from '../world/rooms';
import type { Facts, FactValue } from './storylets';

/** A room's display name, lower-cased at the start so it reads mid-sentence ("fell in the pot corridor"). */
export function placeName(rooms: Readonly<Record<RoomId, RoomDef>>, roomId: RoomId): string {
	const name = t(rooms[roomId]?.name ?? roomId);
	return name.charAt(0).toLowerCase() + name.slice(1);
}

/**
 * The world-state facts storylets match on, flattened from the save and the
 * current run. Scalar facts are camelCase and double as line placeholders;
 * per-id facts are `kind:id` or `kind:id:field`. Absent facts are left out,
 * so `{ exists: false }` can test for them.
 */
export function buildFacts(save: Readonly<KingdomSave>, rooms: Readonly<Record<RoomId, RoomDef>>, run?: Readonly<RunState>): Facts {
	const f: Record<string, FactValue> = {};
	const { generation } = save;
	f.generation = generation;
	f.heir = save.heir.name;
	f.bank = save.bank;
	f.heirs = save.history.length;

	// The family's deaths, the last heir and the one before.
	const deaths = save.history.filter((h) => h.cause === 'died');
	f.deaths = deaths.length;
	for (const h of deaths) if (h.roomId) f[`deaths:${h.roomId}`] = ((f[`deaths:${h.roomId}`] as number | undefined) ?? 0) + 1;
	const first = save.history[0];
	if (first) f.founder = first.heirName;
	const last = save.history[save.history.length - 1];
	if (last) {
		f.lastHeir = last.heirName;
		f.lastCause = last.cause;
		f.lastCoinsLost = last.coinsLost;
		f.lastCoinsBanked = last.coinsBanked;
		if (last.roomId) {
			f.lastRoom = last.roomId;
			f.lastPlace = placeName(rooms, last.roomId);
			f.lastArea = rooms[last.roomId]?.area ?? 'village';
			f.lastRoomDeaths = (f[`deaths:${last.roomId}`] as number | undefined) ?? 0;
			f.lastRoomDeathsWord = countWord(f.lastRoomDeaths);
			f.lastAreaDeaths = deaths.filter((h) => h.roomId && (rooms[h.roomId]?.area ?? 'village') === f.lastArea).length;
			if (lyingRelics(save).some((r) => r.roomId === last.roomId && r.generation === last.generation)) f.lastRelicWaiting = true;
		}
		const lastFound = last.finds?.[last.finds.length - 1];
		if (lastFound) f.lastFound = lastFound;
	}
	const line = heirLine(save.history);
	if (line) f.heirLine = line;
	const elder = save.history[save.history.length - 2];
	if (elder) {
		f.elderHeir = elder.heirName;
		f.elderCause = elder.cause;
		if (elder.roomId) {
			f.elderRoom = elder.roomId;
			f.elderPlace = placeName(rooms, elder.roomId);
		}
	}

	// Rooms: current state, when it changed, whether anyone has been there.
	let changed = 0;
	let changedNow = 0;
	let visited = 0;
	for (const [id, rec] of Object.entries(save.rooms)) {
		f[`room:${id}`] = rec.stateId;
		if (rec.visited) {
			f[`visited:${id}`] = true;
			visited++;
		}
		if (rec.stateId !== 'base') {
			changed++;
			f[`room:${id}:changed`] = rec.changedInGeneration;
			if (rec.changedInGeneration === generation) changedNow++;
		}
	}
	// One room that changed at this handoff, by id so the pick is stable. Only rooms an heir has
	// seen, so the map can show it; the rest are counted as unseen. Lines already name where the
	// last heir fell, so a different room comes first.
	const changedNowIds = Object.keys(save.rooms)
		.sort()
		.filter((id) => save.rooms[id]?.stateId !== 'base' && save.rooms[id]?.changedInGeneration === generation);
	const seenIds = changedNowIds.filter((id) => save.rooms[id]?.visited);
	const changedNowId = seenIds.find((id) => id !== last?.roomId) ?? seenIds[0];
	if (changedNowId) {
		f.changedPlace = placeName(rooms, changedNowId);
		f.changedOthers = seenIds.length - 1;
		// Lines that say "since X fell there, Y changed" need Y to be another room.
		if (changedNowId !== last?.roomId) f.changedElsewhere = true;
	}
	if (changedNowIds.length > seenIds.length) f.changedUnseen = changedNowIds.length - seenIds.length;
	f.changedRooms = changed;
	f.changedThisGeneration = changedNow;
	f.roomsVisited = visited;

	// Relics left where heirs fell. The one an enemy carries lies nowhere (#638).
	const lying = lyingRelics(save);
	f.relics = lying.length;
	f.relicCoins = lying.reduce((sum, r) => sum + r.coins, 0);
	for (const r of lying) f[`relic:${r.roomId}`] = true;

	// Magic: copies owned per item, from every find.
	f.items = save.items.length;
	f.finds = save.finds.length;
	for (const find of save.finds) f[`item:${find.itemId}`] = ((f[`item:${find.itemId}`] as number | undefined) ?? 0) + 1;
	// An M1 save owns items with no finds recorded.
	for (const id of save.items) f[`item:${id}`] ??= 1;

	// Ancestor stashes: waiting means this heir may open it now.
	f.stashesHidden = save.stashes.length;
	f.stashesWaiting = save.stashes.filter((s) => !s.opened && s.opensFrom <= generation).length;
	f.stashesOpened = save.stashes.filter((s) => s.opened).length;
	const waiting = save.stashes.find((s) => !s.opened && s.opensFrom <= generation);
	if (waiting) {
		f.stashHider = waiting.hiddenBy.name;
		f.stashPlace = placeName(rooms, waiting.roomId);
	}

	// Guardians and seals.
	let spared = 0;
	let slain = 0;
	for (const [id, g] of Object.entries(save.guardians)) {
		f[`guardian:${id}:met`] = g.met.length;
		f[`guardian:${id}:spared`] = g.spared;
		f[`guardian:${id}:slain`] = g.slain;
		f[`guardian:${id}:disposition`] = g.disposition;
		if (g.lastOutcome) f[`guardian:${id}:last`] = g.lastOutcome;
		// M3a (#278): tolls paid, the gift, this generation's ending, and who paid, spared or slew it last.
		f[`guardian:${id}:paid`] = g.paid ?? 0;
		f[`guardian:${id}:gifted`] = g.gifted ?? false;
		const deeds = g.deeds ?? [];
		const now = deeds.at(-1);
		if (now && now.generation === generation) f[`guardian:${id}:now`] = now.outcome;
		const name = camel(id);
		for (const [outcome, role] of [['paid', 'Payer'], ['spared', 'Sparer'], ['slain', 'Slayer']] as const) {
			const by = [...deeds].reverse().find((d) => d.outcome === outcome);
			if (by) f[`${name}${role}`] = by.heirName;
		}
		spared += g.spared;
		slain += g.slain;
	}
	f.guardiansSpared = spared;
	f.guardiansSlain = slain;
	let sealsBroken = 0;
	for (const [id, s] of Object.entries(save.seals)) {
		f[`seal:${id}`] = s.broken;
		if (s.broken) sealsBroken++;
	}
	f.sealsBroken = sealsBroken;
	f.danger = dangerLevel(save);
	// Lit waystones (D35): world/ lights a pair when its seal breaks, or at the next run start for an older save.
	for (const [id, w] of Object.entries(save.waystones)) if (w.lit) f[`waystone:${id}`] = true;

	// Minnow's boat (#724) lies at the willow gate once an earlier heir has been to the hut, as world/ has it.
	const hut = save.rooms['fishers-hut'];
	if (hut?.visited && (hut.firstVisitedIn ?? 1) < generation) f.boat = true;

	// The river's turns (D37). This handoff's turn is saved before generation:started, so the
	// chronicle sees it. Like changedPlace, only a room an heir has seen is named.
	const turns = save.regionEvents.filter((e) => e.area === 'river');
	f.riverTurns = turns.length;
	const lastTurn = turns[turns.length - 1];
	if (lastTurn) {
		f.lastRiverTurn = lastTurn.kind;
		if (lastTurn.generation === generation) {
			f.riverTurn = lastTurn.kind;
			const seen = [...lastTurn.rooms].sort().find((id) => save.rooms[id]?.visited);
			if (seen) f.riverTurnPlace = placeName(rooms, seen);
		}
	}

	// This run.
	if (run) {
		f.pouch = run.pouch;
		f.runRooms = run.roomsVisited.length;
	}
	return f;
}

/** A guardian id as a fact name: `old-stag` becomes `oldStag`. */
const camel = (id: string): string => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

/** Past heirs this many or fewer are all named in `heirLine`; past that, the middle ones are counted. */
export const HEIR_LINE_NAMES = 4;

/**
 * The family's heirs so far, oldest first: "Aldric, then Jory, then Osric".
 * One name per generation. A long line keeps the founder and the last heir
 * and counts the rest: "Aldric, then 4 more, then Osric".
 */
export function heirLine(history: KingdomSave['history']): string {
	const names: string[] = [];
	for (let i = 0; i < history.length; i++) if (history[i + 1]?.generation !== history[i].generation) names.push(history[i].heirName);
	if (names.length <= HEIR_LINE_NAMES) return names.join(', then ');
	return `${names[0]}, then ${names.length - 2} more, then ${names[names.length - 1]}`;
}

const COUNT_WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** A count to open a sentence with: spelled out up to ten, then "More than ten". */
export function countWord(n: number): string {
	return COUNT_WORDS[n] ?? 'More than ten';
}

/** Placeholder values for a line: every string or number fact with a plain name. */
export function lineVars(facts: Facts): Record<string, string | number> {
	const vars: Record<string, string | number> = {};
	for (const [name, value] of Object.entries(facts)) if (/^\w+$/.test(name) && typeof value !== 'boolean') vars[name] = value;
	return vars;
}

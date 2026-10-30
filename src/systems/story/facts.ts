import type { RunState } from '@core/entities';
import type { KingdomSave } from '@core/kingdom';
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
			if (save.relics.some((r) => r.roomId === last.roomId && r.generation === last.generation)) f.lastRelicWaiting = true;
		}
		const lastFound = last.finds?.[last.finds.length - 1];
		if (lastFound) f.lastFound = lastFound;
	}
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
	// One room that changed at this handoff, by id so the pick is stable. Lines already name
	// where the last heir fell, so a different room comes first.
	const changedNowIds = Object.keys(save.rooms)
		.sort()
		.filter((id) => save.rooms[id]?.stateId !== 'base' && save.rooms[id]?.changedInGeneration === generation);
	const changedNowId = changedNowIds.find((id) => id !== last?.roomId) ?? changedNowIds[0];
	if (changedNowId) {
		f.changedPlace = placeName(rooms, changedNowId);
		f.changedOthers = changedNowIds.length - 1;
	}
	f.changedRooms = changed;
	f.changedThisGeneration = changedNow;
	f.roomsVisited = visited;

	// Relics left where heirs fell.
	f.relics = save.relics.length;
	f.relicCoins = save.relics.reduce((sum, r) => sum + r.coins, 0);
	for (const r of save.relics) f[`relic:${r.roomId}`] = true;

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

	// This run.
	if (run) {
		f.pouch = run.pouch;
		f.runRooms = run.roomsVisited.length;
	}
	return f;
}

/** Placeholder values for a line: every string or number fact with a plain name. */
export function lineVars(facts: Facts): Record<string, string | number> {
	const vars: Record<string, string | number> = {};
	for (const [name, value] of Object.entries(facts)) if (/^\w+$/.test(name) && typeof value !== 'boolean') vars[name] = value;
	return vars;
}

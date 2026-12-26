import type { RegionEvent, RoomRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
import type { RoomDef } from '../world/rooms';
import { chooseChanges, successorsOf, type RoomChange, type RoomDeeds } from './rules';

/**
 * The river's turn (D37): every third generation after the family first reaches
 * the river, the river floods, and the next time it silts. Pure, like rules.ts.
 */

export const RIVER_TURN_EVERY = 3;
/** Rooms one turn may move, on top of the usual 2-3 changes. */
export const RIVER_TURN_ROOMS = 5;

export type RiverTurnKind = RegionEvent['kind'];

export interface RiverTurn {
	event: RegionEvent;
	changes: Required<RoomChange>[];
}

/** Whether the heir of `generation` meets a river's turn, given the generation whose heir first entered the river. */
export function riverTurnDue(reachedIn: number | null, generation: number): boolean {
	return reachedIn !== null && generation > reachedIn && (generation - reachedIn) % RIVER_TURN_EVERY === 0;
}

/**
 * States a room may move to in a turn of `kind`: successors listing `flood`.
 * A `silted` tell marks a silt state (it follows a flooded one); any other is a flood.
 */
export function turnStates(room: RoomDef, current: RoomStateId, generation: number, kind: RiverTurnKind): RoomStateId[] {
	return successorsOf(room, current, generation).filter((id) => {
		const s = room.states[id]!;
		return Boolean(s.deeds?.includes('flood')) && (s.tell?.kind === 'silted') === (kind === 'silt');
	});
}

/**
 * The river's turn for the heir of `generation`: flood if the last turn was not
 * one, else silt; if no room can take that kind, the other. Up to five river
 * rooms not in `exclude` (the usual changes win a room), picked by `rng`.
 * Null when no river room can move.
 */
export function chooseRiverTurn(opts: {
	rooms: Record<RoomId, RoomDef>;
	records: Record<RoomId, RoomRecord | undefined>;
	generation: number;
	previous: readonly RegionEvent[];
	exclude: readonly RoomId[];
	rng: Rng;
}): RiverTurn | null {
	const { rooms, records, generation, previous, exclude, rng } = opts;
	const last = previous.filter((e) => e.area === 'river').at(-1);
	const kinds: RiverTurnKind[] = last?.kind === 'flood' ? ['silt', 'flood'] : ['flood', 'silt'];
	const river = Object.values(rooms).filter((r) => r.area === 'river' && !exclude.includes(r.id));
	for (const kind of kinds) {
		const movable = river
			.map((room) => {
				const from = records[room.id]?.stateId ?? 'base';
				return { room, from, states: turnStates(room, from, generation, kind) };
			})
			.filter((c) => c.states.length > 0);
		if (!movable.length) continue;
		const order = Object.keys(rooms);
		const picked = rng.shuffle(movable).slice(0, RIVER_TURN_ROOMS).sort((a, b) => order.indexOf(a.room.id) - order.indexOf(b.room.id));
		const changes = picked.map((c) => ({ roomId: c.room.id, from: c.from, stateId: rng.pick(c.states), reason: 'flood' as const }));
		return { event: { area: 'river', kind, generation, rooms: changes.map((c) => c.roomId) }, changes };
	}
	return null;
}

/**
 * Everything that changes at one handoff: the usual 2-3 changes, then the river's
 * turn if one is due. What generation/ decides at a death, and what the
 * simulations replay.
 */
export function planHandoff(opts: {
	rooms: Record<RoomId, RoomDef>;
	records: Record<RoomId, RoomRecord | undefined>;
	deeds: Record<RoomId, RoomDeeds | undefined>;
	seed: number;
	generation: number;
	regionEvents: readonly RegionEvent[];
	riverReachedIn: number | null;
	/** The heir grew old at home instead of falling (#589). */
	peaceful?: boolean;
}): { changes: Required<RoomChange>[]; region: RiverTurn | null } {
	const { rooms, records, deeds, seed, generation, regionEvents, riverReachedIn, peaceful } = opts;
	const changes = chooseChanges({ rooms, records, deeds, generation, peaceful, rng: new Rng(seed).fork(`generation:${generation}`) });
	const region = riverTurnDue(riverReachedIn, generation)
		? chooseRiverTurn({ rooms, records, generation, previous: regionEvents, exclude: changes.map((c) => c.roomId), rng: new Rng(seed).fork(`region:${generation}`) })
		: null;
	return { changes, region };
}

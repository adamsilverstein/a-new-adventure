import type { RoomRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { ChangeReason, HeirAge, RoomId, RoomStateId } from '@core/types';
import type { RoomDef } from '../world/rooms';

/**
 * Pure rules for what the kingdom remembers between heirs. Kept free of the
 * context so the same deeds and seed always give the same kingdom.
 */

/** What one heir did in one room during their run. */
export interface RoomDeeds {
	died: boolean;
	/** Breakables smashed and cracked walls broken. */
	smashed: number;
	/** Enemies killed. */
	fought: number;
	visited: boolean;
}

/** Moved to core so `room:changed` can carry it. Re-exported for existing imports. */
export type { ChangeReason };

export interface RoomChange {
	roomId: RoomId;
	stateId: RoomStateId;
	reason: ChangeReason;
}

export const MIN_CHANGES = 2;
export const MAX_CHANGES = 3;

export function emptyDeeds(): RoomDeeds {
	return { died: false, smashed: 0, fought: 0, visited: false };
}

/** How strongly a room remembers the heir. Dying there outweighs everything else. */
export function deedScore(d: RoomDeeds): number {
	return (d.died ? 100 : 0) + 3 * d.smashed + 3 * d.fought + (d.visited ? 1 : 0);
}

export function reasonFor(d: RoomDeeds): ChangeReason {
	if (d.died) return 'died';
	if (d.smashed > 0) return 'smashed';
	if (d.fought > 0) return 'fought';
	if (d.visited) return 'visited';
	return 'time';
}

/** States a room may move to in `generation`: non-base, not its current state, old enough. */
function statesFor(room: RoomDef, current: RoomStateId, generation: number): RoomStateId[] {
	return Object.entries(room.states)
		.filter(([id, s]) => id !== 'base' && id !== current && generation >= (s.minGeneration ?? 2))
		.map(([id]) => id);
}

/**
 * Pick 2-3 rooms to change for the heir of `generation`, from rooms still in
 * their base state. Rooms the last heir died in, smashed up or fought through
 * go first; the rest are filled by `rng`. Changes are permanent: a changed
 * room never changes back or rerolls.
 */
export function chooseChanges(opts: {
	rooms: Record<RoomId, RoomDef>;
	records: Record<RoomId, RoomRecord | undefined>;
	deeds: Record<RoomId, RoomDeeds | undefined>;
	generation: number;
	rng: Rng;
}): RoomChange[] {
	const { rooms, records, deeds, generation, rng } = opts;
	const candidates = Object.values(rooms)
		.map((room) => {
			const current = records[room.id]?.stateId ?? 'base';
			const d = deeds[room.id] ?? emptyDeeds();
			return { room, current, d, score: deedScore(d), states: statesFor(room, current, generation) };
		})
		.filter((c) => c.current === 'base' && c.states.length > 0);
	// Shuffle first so equal scores break by seed, then a stable sort by score.
	const ranked = rng.shuffle(candidates).sort((a, b) => b.score - a.score);
	const withDeeds = ranked.filter((c) => c.score > 0).length;
	const count = Math.min(ranked.length, Math.max(MIN_CHANGES, Math.min(MAX_CHANGES, withDeeds)));
	return ranked.slice(0, count).map((c) => ({ roomId: c.room.id, stateId: rng.pick(c.states), reason: reasonFor(c.d) }));
}

const NAMES = ['Bryn', 'Cael', 'Della', 'Edmund', 'Fenna', 'Gareth', 'Hild', 'Iwan', 'Jory', 'Kestra', 'Lowen', 'Maud', 'Nye', 'Osric', 'Petra'];
const NUMERALS = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];

/**
 * The heir of `generation` (2+) for a kingdom seed. Generation 1 is the
 * founder's heir from the save. Names repeat with a numeral once the list runs out.
 */
export function heirNameFor(seed: number, generation: number): string {
	const names = new Rng(seed).fork('generation:names').shuffle(NAMES);
	const i = Math.max(0, generation - 2);
	const name = names[i % names.length] ?? 'Heir';
	const round = Math.floor(i / names.length) + 1;
	return name + (NUMERALS[round - 1] ?? ` ${round}`);
}

const AGES: readonly HeirAge[] = ['young', 'adult', 'old'];

/** Each heir takes up the sword at a different age, so the line reads young, adult, old, then round again. */
export function ageFor(generation: number): HeirAge {
	return AGES[(Math.max(1, generation) - 1) % AGES.length]!;
}

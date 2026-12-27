import type { Grudge } from '@core/kingdom';
import type { RoomStateId } from '@core/types';
import { dangerSpawns } from './danger';
import type { RoomDef, SpawnDef } from './types';

/**
 * Which of a room's spawns wears the cape: the one that took it, or another of its kind when that one no longer
 * stands there (the room has changed, the danger level moved the extra enemies, or it was no spawn of the room's).
 * Null when none of its kind is left.
 */
export function thiefSpawn(grudge: Grudge, spawns: readonly SpawnDef[]): SpawnDef | null {
	const kin = spawns.filter((s) => s.kind === grudge.kind);
	// One on a perch can't be walked up to, so it is the last to stand in.
	return kin.find((s) => s.id === grudge.spawnId) ?? kin.find((s) => !s.perch) ?? kin[0] ?? null;
}

/** Everyone who will stand in a room in `stateId`, at a danger level. */
export function spawnsIn(room: RoomDef, stateId: RoomStateId, danger: number, seed: number): SpawnDef[] {
	return [...(room.states[stateId] ?? room.states.base).spawns, ...dangerSpawns(room, stateId, danger, seed)];
}

import { STAYED_ID } from '@core/danger';
import type { Grudge } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomStateId } from '@core/types';
import { arrival } from '.';
import { MARGIN, clearanceOf, dangerSpawns, floorSpots, inSight, type Spot } from './danger';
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

/**
 * An ambusher that felled an heir where nobody of its kind lives stays there itself (#715): on open floor, as far from
 * the doors as any other enemy. Null for any other thief, where one of its kind stands, or where there is no floor for it.
 */
function stayedBehind(grudge: Grudge, room: RoomDef, stateId: RoomStateId, others: readonly SpawnDef[], seed: number): SpawnDef | null {
	if (grudge.spawnId !== STAYED_ID || grudge.roomId !== room.id || thiefSpawn(grudge, others)) return null;
	const state = room.states[stateId] ?? room.states.base;
	const doors = room.doors.map((d) => arrival(room, d));
	const clear = (p: Spot, q: Spot, d: number) => Math.hypot(p.x - q.x, p.z - q.z) >= d;
	const spots = floorSpots(room, state).filter((p) => doors.every((d) => clear(p, d, clearanceOf(grudge.kind))) && others.every((s) => clear(p, s, MARGIN.spawn)));
	if (!spots.length) return null;
	return { id: STAYED_ID, kind: grudge.kind, ...new Rng(seed).fork(`stayed:${room.id}:${stateId}`).pick(inSight(room, state)(spots)) };
}

/** Everyone who will stand in a room in `stateId`, at a danger level, with an ambusher that stayed for `grudge` if one did. */
export function spawnsIn(room: RoomDef, stateId: RoomStateId, danger: number, seed: number, grudge?: Grudge): SpawnDef[] {
	const own = [...(room.states[stateId] ?? room.states.base).spawns, ...dangerSpawns(room, stateId, danger, seed)];
	const stayed = grudge && stayedBehind(grudge, room, stateId, own, seed);
	return stayed ? [...own, stayed] : own;
}

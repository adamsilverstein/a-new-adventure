import { DANGER, STAYED_ID } from '@core/danger';
import type { Grudge, KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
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

/** Metres the thief keeps from whatever surprises/ leaves in a room: a traveller hurt or buried there, and a chest that got away. */
const KEPT = { traveller: 3, hoard: 1.5, water: 0.5 } as const;
/** What a caster that stayed keeps from doors, metres, where a room is too small or too wet for the usual distance. */
const CASTER_NEARER = 7;

/** The part of surprises/'s slice that lies in a room, wherever it is from. */
interface Leftovers {
	traveller?: (Spot & { roomId: RoomId; helped: boolean }) | null;
	hoards?: (Spot & { roomId: RoomId })[];
}

type Held = Pick<KingdomSave, 'grudge' | 'systems'>;

/**
 * Where an ambusher that felled an heir waits for the next one (#715): on dry, open floor, as far from the doors as any
 * other enemy where there is room for that, and clear of everyone who may stand there at any danger level, so it doesn't move as the danger grows.
 * Null when the grudge is not an ambusher's or not in this room, or where there is no floor for it.
 */
export function stayedSpot(room: RoomDef, stateId: RoomStateId, held: Held, seed: number): Spot | null {
	const { grudge } = held;
	if (grudge?.spawnId !== STAYED_ID || grudge.roomId !== room.id) return null;
	const state = room.states[stateId] ?? room.states.base;
	const left = held.systems.surprises as Leftovers | undefined;
	const clear = [
		...state.spawns.map((s) => ({ ...s, by: MARGIN.spawn })),
		...dangerSpawns(room, stateId, DANGER.max, seed).map((s) => ({ ...s, by: MARGIN.spawn })),
		...[left?.traveller].flatMap((r) => (r && r.roomId === room.id && !r.helped ? [{ ...r, by: KEPT.traveller }] : [])),
		...(left?.hoards ?? []).flatMap((h) => (h.roomId === room.id ? [{ ...h, by: KEPT.hoard }] : [])),
	];
	const water = state.blocks.filter((b) => b.kind === 'water');
	const dry = (p: Spot) => water.every((b) => Math.max(Math.abs(p.x - b.x) - b.w / 2, Math.abs(p.z - b.z) - b.d / 2) >= KEPT.water);
	// Shuffled before anything is ruled out, so it stays put when something new lies elsewhere in the room.
	const spots = new Rng(seed).fork(`stayed:${room.id}:${stateId}`).shuffle(floorSpots(room, state)).filter((p) => dry(p) && clear.every((q) => Math.hypot(p.x - q.x, p.z - q.z) >= q.by));
	const doors = room.doors.map((d) => arrival(room, d));
	for (const by of [clearanceOf(grudge.kind), ...(grudge.kind === 'caster' ? [CASTER_NEARER] : [])]) {
		const off = spots.filter((p) => doors.every((d) => Math.hypot(p.x - d.x, p.z - d.z) >= by));
		if (off.length) return inSight(room, state)(off)[0]!;
	}
	return null;
}

/** Everyone who will stand in a room in `stateId`, at a danger level. With `held`, also the ambusher that stayed with an heir's cape, where nobody of its kind lives to wear it. */
export function spawnsIn(room: RoomDef, stateId: RoomStateId, danger: number, seed: number, held?: Held): SpawnDef[] {
	const own = [...(room.states[stateId] ?? room.states.base).spawns, ...dangerSpawns(room, stateId, danger, seed)];
	if (!held?.grudge || thiefSpawn(held.grudge, own)) return own;
	const spot = stayedSpot(room, stateId, held, seed);
	return spot ? [...own, { id: STAYED_ID, kind: held.grudge.kind, ...spot }] : own;
}

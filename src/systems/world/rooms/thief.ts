import { DANGER, STAYED_ID } from '@core/danger';
import type { Grudge, KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
import { arrival } from '.';
import { MARGIN, clearanceOf, dangerSpawns, floorSpots, inSight, isFirstLook, type Spot } from './danger';
import type { RoomDef, SpawnDef } from './types';

/** An enemy this near to floor the heir can walk to can be got at, metres. */
const AT_HAND = 1;

/** Whether an heir can walk up to somebody at a spot, from an open door: nobody can across water, or on an islet (#725). */
export function canReach(room: RoomDef, stateId: RoomStateId): (at: Spot) => boolean {
	const floor = floorSpots(room, room.states[stateId] ?? room.states.base);
	return (at) => floor.some((p) => Math.hypot(p.x - at.x, p.z - at.z) <= AT_HAND);
}

/**
 * Which of a room's spawns wears the cape: the one that took it, or another of its kind when that one no longer
 * stands there (the room has changed, the danger level moved the extra enemies, or it was no spawn of the room's) or
 * can't be walked up to. Null when none of its kind is left.
 */
export function thiefSpawn(grudge: Grudge, spawns: readonly SpawnDef[], reach: (at: Spot) => boolean): SpawnDef | null {
	const kin = spawns.filter((s) => s.kind === grudge.kind);
	const near = kin.filter(reach);
	// One on a perch keeps its distance, so it is the last to stand in.
	return near.find((s) => s.id === grudge.spawnId) ?? near.find((s) => !s.perch) ?? near[0] ?? kin.find((s) => s.id === grudge.spawnId) ?? kin[0] ?? null;
}

/** Who takes the cape for a killer nobody can walk up to: the nearest that can be, of either kind, else one that stays behind (#715). Null when the killer can wear it itself. */
export function wearerFor(room: RoomDef, stateId: RoomStateId, spawns: readonly SpawnDef[], killer: string): Pick<Grudge, 'kind' | 'spawnId'> | null {
	const by = spawns.find((s) => s.id === killer);
	const reach = canReach(room, stateId);
	if (!by || (by.kind !== 'rusher' && by.kind !== 'caster') || reach(by)) return null;
	const off = (s: Spot) => Math.hypot(s.x - by.x, s.z - by.z);
	const [near] = spawns.flatMap((s) => ((s.kind === 'rusher' || s.kind === 'caster') && reach(s) ? [{ kind: s.kind, spawnId: s.id, off: off(s) }] : [])).sort((a, b) => a.off - b.off);
	return near ? { kind: near.kind, spawnId: near.spawnId } : { kind: by.kind, spawnId: STAYED_ID };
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
	return held.grudge?.spawnId === STAYED_ID && held.grudge.roomId === room.id ? openSpot(room, stateId, held, held.grudge.kind, seed) : null;
}

function openSpot(room: RoomDef, stateId: RoomStateId, held: Held, kind: Grudge['kind'], seed: number): Spot | null {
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
	for (const by of [clearanceOf(kind), ...(kind === 'caster' ? [CASTER_NEARER] : [])]) {
		const off = spots.filter((p) => doors.every((d) => Math.hypot(p.x - d.x, p.z - d.z) >= by));
		if (off.length) return inSight(room, state)(off)[0]!;
	}
	return null;
}

/** Everyone who will stand in a room in `stateId`, at a danger level. With `held`, also one that stayed with an heir's cape (#715), where nobody of its kind that can be walked up to lives to wear it. */
export function spawnsIn(room: RoomDef, stateId: RoomStateId, danger: number, seed: number, held?: Held): SpawnDef[] {
	const added = dangerSpawns(room, stateId, danger, seed);
	// On a first look at the river nobody added shoots; the caster comes to the same spot from the next level on.
	if (isFirstLook(room.area, danger)) for (const s of added) if (s.kind === 'caster') s.kind = 'rusher';
	const own = [...(room.states[stateId] ?? room.states.base).spawns, ...added];
	const grudge = held?.grudge;
	if (!grudge || grudge.roomId !== room.id) return own;
	const reach = canReach(room, stateId);
	const wearer = thiefSpawn(grudge, own, reach);
	if (wearer ? reach(wearer) : grudge.spawnId !== STAYED_ID) return own;
	const spot = openSpot(room, stateId, held, grudge.kind, seed);
	return spot ? [...own, { id: STAYED_ID, kind: grudge.kind, ...spot }] : own;
}

/**
 * The grudge once a room has become `stateId`: worn by whoever stands there to wear it, or null when it is over because
 * nobody of its kind does. With `stays`, one stays behind for it instead (#725).
 */
export function settleGrudge(grudge: Grudge, room: RoomDef, stateId: RoomStateId, danger: number, seed: number, systems: Held['systems'], stays: boolean): Grudge | null {
	const reach = canReach(room, stateId);
	const wearer = (g: Grudge) => thiefSpawn(g, spawnsIn(room, stateId, danger, seed, { grudge: g, systems }), reach);
	const who = wearer(grudge) ?? (stays ? wearer({ ...grudge, spawnId: STAYED_ID }) : null);
	return who && (who.id === grudge.spawnId ? grudge : { ...grudge, spawnId: who.id });
}

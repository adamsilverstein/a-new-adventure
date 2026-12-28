import { WAVE_ID } from '@core/danger';
import { Rng } from '@core/rng';
import type { RoomStateId } from '@core/types';
import { floorSpots, type DangerKind, type Spot } from './danger';
import type { RoomDef, SpawnDef } from './types';

type WaveKind = Exclude<DangerKind, 'tank'>;

/**
 * Who comes when the doors slam (#588), by danger level: two waves each. The first level is for an
 * heir with three hearts and no finds, so it brings one full rusher, alone, after two weak ones.
 * From the next one on the second wave is bigger, and comes while one of the first still stands.
 */
export const AMBUSH_WAVES: readonly (readonly (readonly WaveKind[])[])[] = [
	[['weak-rusher', 'weak-rusher'], ['rusher']],
	[
		['weak-rusher', 'rusher'],
		['caster', 'weak-rusher', 'weak-rusher'],
	],
	[
		['rusher', 'rusher'],
		['caster', 'swarm', 'rusher'],
	],
	[
		['rusher', 'rusher', 'caster'],
		['swarm', 'rusher', 'rusher'],
	],
];

const SWARM_COUNT = 4;
/** Metres from the heir: past every lunge, so nobody arrives already in reach, and near enough to be on screen. Then from each other. */
const FROM_HEIR = 4.5;
const IN_SIGHT = 7;
/** The second wave may land this far off, to come from the heir's other side out of a hedge they can see. */
const BEHIND = 10;
const APART = 2;
/** An enemy further than this from ground the heir can walk to can't be got at, metres. */
const ACROSS = 1.5;
/** Places a wave needs to choose from, where the heir can be walked to. */
const ENOUGH = 12;
/** The hedge stands this far inside the room's edge. */
const HEDGE = 0.6;
/** What the camera shows round the heir, metres: to each side, up the screen and down it. The eyes have to be seen. */
const VIEW = { side: 7.5, up: 9, down: 4 };
/** Nobody breaks out of the hedge this near a door's middle, metres: its planks are about to fall there. */
const OFF_DOOR = 2.5;
/** Blocks nobody leaps through. */
const TALL = new Set(['wall', 'pillar', 'platform', 'rubble']);

/** Someone in a wave, and the place in the hedge they break out of. */
export type Ambusher = SpawnDef & { from: Spot };

/** Whether a place in the hedge is beside a door. */
export const byDoor = (room: RoomDef, p: Spot) =>
	room.doors.some((d) => {
		const [x, z] = { north: [d.offset, -room.size.depth / 2], south: [d.offset, room.size.depth / 2], east: [room.size.width / 2, d.offset], west: [-room.size.width / 2, d.offset] }[d.side] as [number, number];
		return Math.hypot(p.x - x, p.z - z) < OFF_DOOR;
	});

/** Whether nothing tall stands between two spots. */
const canLeap = (blocks: RoomDef['states']['base']['blocks'], from: Spot, p: Spot) =>
	blocks.every((b) => !TALL.has(b.kind) || Math.max(from.x, p.x) < b.x - b.w / 2 || Math.min(from.x, p.x) > b.x + b.w / 2 || Math.max(from.z, p.z) < b.z - b.d / 2 || Math.min(from.z, p.z) > b.z + b.d / 2);

/** The nearest hedge to a spot, with nothing tall between, and how far off it is. */
export function hedgeBy(room: RoomDef, blocks: RoomDef['states']['base']['blocks'], p: Spot): { from: Spot; gap: number } {
	const hw = room.size.width / 2 - HEDGE;
	const hd = room.size.depth / 2 - HEDGE;
	const sides = [
		{ x: p.x, z: -hd },
		{ x: -hw, z: p.z },
		{ x: hw, z: p.z },
		{ x: p.x, z: hd },
	].map((from) => ({ from, gap: Math.hypot(from.x - p.x, from.z - p.z) }));
	const clear = sides.filter(({ from }) => canLeap(blocks, from, p));
	return (clear.length ? clear : sides).reduce((a, b) => (b.gap < a.gap ? b : a));
}

/**
 * Where a wave arrives, as near a hedge as there is: floor the heir can walk to, by the rules danger places enemies by (#569).
 * Only ground an enemy can walk to the heir from, unless there is too little: `fitsAmbush` says so beforehand.
 * Their ids carry `ADDED_ID`, so they pay half and don't make the room likelier to change.
 * `sees` says whether a place in the hedge is on screen, so its eyes can be found; without it, a box round the heir.
 * `shows` says whether someone who lands at a spot could be seen whole: nobody lands under a touch button or the hearts, if there is room elsewhere (#710).
 * `away`: where the wave before came from, so this one comes from the heir's other side if it can.
 */
export function ambushWave(room: RoomDef, stateId: RoomStateId, level: number, wave: number, heir: Spot, seed: number, sees: (p: Spot) => boolean = (p) => Math.abs(p.x - heir.x) <= VIEW.side && heir.z - p.z <= VIEW.up && p.z - heir.z <= VIEW.down, away: Spot | null = null, shows: (p: Spot) => boolean = () => true): Ambusher[] {
	const state = room.states[stateId] ?? room.states.base;
	const kinds = AMBUSH_WAVES[Math.min(level, AMBUSH_WAVES.length - 1)]?.[wave] ?? [];
	const rng = new Rng(seed).fork(`ambush:${room.id}:${wave}`);
	const far = (p: Spot, q: Spot, d: number) => Math.hypot(p.x - q.x, p.z - q.z) >= d;
	const near = floorSpots(room, state, heir).filter((p) => far(p, heir, FROM_HEIR));
	const reached = near.length >= ENOUGH ? near : floorSpots(room, state).filter((p) => far(p, heir, FROM_HEIR));
	const shown = reached.filter(shows);
	const spots = shown.length >= ENOUGH ? shown : reached;
	const hedges = new Map(spots.map((p) => [p, hedgeBy(room, state.blocks, p)]));
	const out: Ambusher[] = [];
	for (const kind of kinds) {
		const free = spots.filter((p) => out.every((s) => far(p, s, APART)));
		if (!free.length) break;
		// Hemmed in by water or walls, the nearest spot there is.
		const seen = free.filter((p) => !far(p, heir, IN_SIGHT));
		const nearest = () => free.reduce((a, b) => (Math.hypot(a.x - heir.x, a.z - heir.z) <= Math.hypot(b.x - heir.x, b.z - heir.z) ? a : b));
		const clear = seen.filter((p) => !byDoor(room, hedges.get(p)!.from));
		const watched = clear.filter((p) => sees(hedges.get(p)!.from));
		const behind = away ? free.filter((p) => { const { from } = hedges.get(p)!; return !far(p, heir, BEHIND) && !byDoor(room, from) && sees(from) && (from.x - heir.x) * (away.x - heir.x) + (from.z - heir.z) * (away.z - heir.z) < 0; }) : [];
		const choice = [behind, watched, clear, seen].find((l) => l.length) ?? [];
		const closest = Math.min(...choice.map((p) => hedges.get(p)!.gap));
		const spot = choice.length ? rng.pick(choice.filter((p) => hedges.get(p)!.gap <= closest + 0.6)) : nearest();
		out.push({ id: `${WAVE_ID}${wave + 1}-${out.length + 1}`, kind, ...spot, from: hedges.get(spot)!.from, ...(kind === 'swarm' && { count: SWARM_COUNT }) });
	}
	return out;
}

/** The wave as it leaps, with the heir and the picture where they are by then: anyone who would land out of sight lands near it, out of the same place in the hedge if that can be. */
export function landInSight(room: RoomDef, stateId: RoomStateId, wave: readonly Ambusher[], heir: Spot, shows: (p: Spot) => boolean): Ambusher[] {
	const out = [...wave];
	if (wave.every(shows)) return out;
	const state = room.states[stateId] ?? room.states.base;
	const gap = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);
	const spots = floorSpots(room, state, heir).filter((p) => gap(p, heir) >= FROM_HEIR && shows(p));
	wave.forEach((s, i) => {
		if (shows(s)) return;
		// Closer together than they would choose, before anyone is out of sight.
		const free = [APART, APART / 2].map((apart) => spots.filter((p) => out.every((o, j) => j === i || gap(p, o) >= apart))).find((l) => l.length) ?? [];
		const near = free.filter((p) => canLeap(state.blocks, s.from, p));
		if (!free.length) return;
		const to = (near.length ? near : free).reduce((a, b) => (gap(b, s) < gap(a, s) ? b : a));
		out[i] = { ...s, ...to, from: near.length ? s.from : hedgeBy(room, state.blocks, to).from };
	});
	return out;
}

/** Whether enemies have somewhere to come from: not to an heir alone on an islet, who would only stand and wait. With `shows`, somewhere they would be seen whole. */
export function fitsAmbush(room: RoomDef, stateId: RoomStateId, heir: Spot, shows: (p: Spot) => boolean = () => true): boolean {
	const state = room.states[stateId] ?? room.states.base;
	return floorSpots(room, state, heir).filter((p) => Math.hypot(p.x - heir.x, p.z - heir.z) >= FROM_HEIR && shows(p)).length >= ENOUGH;
}

/** Whether everyone at `foes` is out of the heir's way: on an islet, say, where neither can walk to the other. */
export function cutOff(room: RoomDef, stateId: RoomStateId, heir: Spot, foes: readonly Spot[]): boolean {
	return outOfReach(floorSpots(room, room.states[stateId] ?? room.states.base, heir), foes);
}

/** The same, for ground already worked out: `floorSpots()` takes about a millisecond. */
export const outOfReach = (ground: readonly Spot[], foes: readonly Spot[]): boolean => ground.length > 0 && foes.every((f) => ground.every((p) => Math.hypot(p.x - f.x, p.z - f.z) > ACROSS));

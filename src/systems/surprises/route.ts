import { DANGER } from '@core/danger';
import { Rng } from '@core/rng';
import type { RoomStateId } from '@core/types';
import { spawnsIn, type RoomDef, type RoomStateDef } from '../world/rooms';
import { byDoor, hedgeBy } from '../world/rooms/ambush';
import { floorSpots, type Spot } from '../world/rooms/danger';
import { behindProp } from '../world/rooms/footprints';
import { atOnce, type Steps } from './steps';

/** Where a runaway goes, in metres: how far off it breaks out, how near it passes the heir, how long its run is, 2.5 seconds at the least at its 5.8 m/s, how much of it has to be in the picture, how far apart its two ends are, how near the hedge a run may begin and end, how far from the near side of the room it ends, and from water; then how many of each to try. */
const RUN = { from: [4, 8], pass: [1.8, 4.5], best: 2.4, length: [14.5, 24], seen: 15, apart: 6.3, hedge: 1.6, near: 4, dry: 0.7, starts: 16, ends: 40 } as const;
/** Grid of `floorSpots`. */
const CELL = 0.5;
/** Spots looked at in one step of the search. */
const EACH = 200;

type Dry = (x: number, z: number) => boolean;
/** Whether a spot is in the picture by the time it has run `far` metres. */
type Shown = (p: Spot, far: number) => boolean;

export interface Route {
	/** The place in the hedge it breaks out of, and the one it dives into. */
	from: Spot;
	to: Spot;
	/** The floor between, corners only. */
	path: Spot[];
}

const key = (x: number, z: number) => (Math.round(x / CELL) + 500) * 1000 + Math.round(z / CELL) + 500;
/** Blocks that hide what lies behind them. */
const HIGH: ReadonlySet<string> = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
const gap = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);

/** Every spot that can be walked to from `start`, and the one before it on the shortest way. */
function flood(floor: ReadonlyMap<number, Spot>, start: Spot): Map<Spot, { back: Spot | null; far: number }> {
	const reached = new Map([[start, { back: null as Spot | null, far: 0 }]]);
	const queue = [start];
	for (let i = 0; i < queue.length; i++) {
		const p = queue[i]!;
		for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
			const q = floor.get(key(p.x + dx * CELL, p.z + dz * CELL));
			if (!q || reached.has(q)) continue;
			reached.set(q, { back: p, far: reached.get(p)!.far + CELL });
			queue.push(q);
		}
	}
	return reached;
}

/** Whether it can run straight from one spot to the other. */
function straight(floor: ReadonlyMap<number, Spot>, a: Spot, b: Spot): boolean {
	const n = Math.ceil(gap(a, b) / (CELL / 2));
	for (let i = 1; i < n; i++) if (!floor.has(key(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n))) return false;
	return true;
}

/** Whether something dropped here can be found: nothing tall stands between it and the camera. */
export function inSight(state: RoomStateDef, p: Spot): boolean {
	if (behindProp(state, p)) return false;
	return state.blocks.every((b) => {
		const [side, off] = [Math.abs(p.x - b.x) - b.w / 2, b.z - b.d / 2 - p.z];
		// The camera looks down from the near side, so a block hides a little less than its own height of floor behind it.
		return !HIGH.has(b.kind) || side > 0.6 || off < 0 || off > (b.h ?? 3) * 0.8;
	});
}

/** Whether a chest lies wholly on dry ground here. `dry` is `ctx.entities.dry`. */
export const lieDry = (dry: Dry, { x, z }: Spot) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => dry(x + dx! * RUN.dry, z + dz! * RUN.dry));

/** Metres a waiting chest keeps from every enemy that may stand in the room, so nobody walks into a fight for it. */
const CLEAR = 3;

/** Where a chest may lie for a later heir: floor they can walk to, dry, in sight, off the foot of the screen and away from every enemy, those danger adds too. Any dry floor where there is no such place. */
export function chestSpots(room: RoomDef, stateId: RoomStateId, seed: number, dry: Dry): Spot[] {
	const state = room.states[stateId] ?? room.states.base;
	const floor = floorSpots(room, state).filter((p) => lieDry(dry, p));
	// At the highest danger level: a level only adds to the one below.
	const foes = spawnsIn(room, stateId, DANGER.max, seed);
	const good = floor.filter((p) => foes.every((q) => gap(p, q) >= CLEAR) && p.z < room.size.depth / 2 - RUN.near && inSight(state, p));
	return good.length ? good : floor;
}

/** The way cut down to its corners. */
function pull(floor: ReadonlyMap<number, Spot>, way: Spot[]): Spot[] {
	const out = [way[0]!];
	for (let i = 0; i < way.length - 1; ) {
		let j = way.length - 1;
		while (j > i + 1 && !straight(floor, way[i]!, way[j]!)) j--;
		out.push(way[(i = j)]!);
	}
	return out;
}

/** How near a line of corners comes to a spot. */
export function nearest(path: readonly Spot[], at: Spot): number {
	return path.slice(1).reduce((best, b, i) => {
		const a = path[i]!;
		const [dx, dz] = [b.x - a.x, b.z - a.z];
		const k = Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
		return Math.min(best, gap(at, { x: a.x + k * dx, z: a.z + k * dz }));
	}, Infinity);
}

/** Metres of a line of corners that are in the picture. */
function lengthIn(path: readonly Spot[], shown: Shown): number {
	let run = 0;
	return path.slice(1).reduce((sum, b, i) => {
		const a = path[i]!;
		const far = gap(a, b);
		const n = Math.ceil(far / CELL);
		const seen = Array.from({ length: n }, (_, k) => (k + 0.5) / n).filter((k) => shown({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, run + far * k));
		run += far;
		return sum + (n ? (far * seen.length) / n : 0);
	}, 0);
}

export const lengthOf = (path: readonly Spot[]) => path.slice(1).reduce((sum, p, i) => sum + gap(p, path[i]!), 0);

/**
 * A runaway's way across a room: out of a hedge the heir can see, past them near enough to be caught, and
 * into another, both on dry ground, and long enough in the picture (`shown`). Only over floor the heir can walk to. Null where no such way exists from here.
 * It is a long search for one frame, so it stops for breath on the way, and after each start it tries.
 */
export function* searchRoute(room: RoomDef, stateId: RoomStateId, heir: Spot, seed: number, sees: (p: Spot) => boolean = () => true, dry: Dry = () => true, shown: Shown = () => true): Steps<Route | null> {
	const state = room.states[stateId] ?? room.states.base;
	const spots = floorSpots(room, state, heir);
	yield;
	const floor = new Map(spots.map((p) => [key(p.x, p.z), p]));
	const rng = new Rng(seed).fork(`runaway:${room.id}`);
	const edge: { p: Spot; from: Spot; ends: boolean }[] = [];
	for (const [i, p] of spots.entries()) {
		if (i % EACH === EACH - 1) yield;
		const { from, gap: off } = hedgeBy(room, state.blocks, p);
		if (off > RUN.hedge || byDoor(room, from) || !lieDry(dry, p)) continue;
		// Never into the near hedge: what it drops there would lie under the foot of the screen.
		edge.push({ p, from, ends: from.z < room.size.depth / 2 - RUN.near && inSight(state, p) });
	}
	const starts = edge.filter(({ p, from }) => gap(p, heir) >= RUN.from[0] && gap(p, heir) <= RUN.from[1] && sees(from));
	let best: { route: Route; score: number } | null = null;
	yield;
	for (let n = 0; n < RUN.starts && starts.length; n++) {
		const [start] = starts.splice(rng.int(0, starts.length - 1), 1);
		const reached = flood(floor, start!.p);
		const ends = edge.filter(({ p, ends }) => ends && (reached.get(p)?.far ?? 0) >= RUN.length[0] && gap(p, start!.p) >= RUN.apart);
		for (let i = 0; i < RUN.ends && ends.length; i++) {
			const end = ends.splice(rng.int(0, ends.length - 1), 1)[0]!;
			const way: Spot[] = [];
			for (let p: Spot | null = end.p; p; p = reached.get(p)!.back) way.unshift(p);
			const path = pull(floor, way);
			const pass = nearest(path, heir);
			const length = lengthOf(path);
			if (pass < RUN.pass[0] || pass > RUN.pass[1] || length < RUN.length[0] || length > RUN.length[1]) continue;
			const score = Math.abs(pass - RUN.best) + rng.next() * 0.5;
			if ((!best || score < best.score) && lengthIn([start!.from, ...path, end.from], shown) >= RUN.seen) best = { route: { from: start!.from, to: end.from, path }, score };
		}
		yield;
	}
	return best?.route ?? null;
}

/** The same search, all at once. */
export const runawayRoute = (...from: Parameters<typeof searchRoute>): Route | null => atOnce(searchRoute(...from));

import { Rng } from '@core/rng';
import type { RoomStateId } from '@core/types';
import type { RoomDef } from '../world/rooms';
import { byDoor, hedgeBy } from '../world/rooms/ambush';
import { floorSpots, type Spot } from '../world/rooms/danger';

/** Where a runaway goes, in metres: how far off it breaks out, how near it passes the heir, how long its run is, and how near the hedge a run may begin and end. */
const RUN = { from: [4, 8], pass: [1.8, 4.5], best: 2.4, length: [9, 22], hedge: 1.6, starts: 8 } as const;
/** Grid of `floorSpots`. */
const CELL = 0.5;

export interface Route {
	/** The place in the hedge it breaks out of, and the one it dives into. */
	from: Spot;
	to: Spot;
	/** The floor between, corners only. */
	path: Spot[];
}

const key = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
const gap = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);

/** Every spot that can be walked to from `start`, and the one before it on the shortest way. */
function flood(floor: ReadonlyMap<string, Spot>, start: Spot): Map<Spot, { back: Spot | null; far: number }> {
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
function straight(floor: ReadonlyMap<string, Spot>, a: Spot, b: Spot): boolean {
	const n = Math.ceil(gap(a, b) / (CELL / 2));
	for (let i = 1; i < n; i++) if (!floor.has(key(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n))) return false;
	return true;
}

/** The way cut down to its corners. */
function pull(floor: ReadonlyMap<string, Spot>, way: Spot[]): Spot[] {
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

export const lengthOf = (path: readonly Spot[]) => path.slice(1).reduce((sum, p, i) => sum + gap(p, path[i]!), 0);

/**
 * A runaway's way across a room: out of a hedge the heir can see, past them near enough to be caught, and
 * into another. Only over floor the heir can walk to. Null where no such way exists from here.
 */
export function runawayRoute(room: RoomDef, stateId: RoomStateId, heir: Spot, seed: number, sees: (p: Spot) => boolean = () => true): Route | null {
	const state = room.states[stateId] ?? room.states.base;
	const spots = floorSpots(room, state, heir);
	const floor = new Map(spots.map((p) => [key(p.x, p.z), p]));
	const rng = new Rng(seed).fork(`runaway:${room.id}`);
	const edge = spots.map((p) => ({ p, ...hedgeBy(room, state.blocks, p) })).filter((e) => e.gap <= RUN.hedge && !byDoor(room, e.from));
	const starts = edge.filter(({ p, from }) => gap(p, heir) >= RUN.from[0] && gap(p, heir) <= RUN.from[1] && sees(from));
	let best: { route: Route; score: number } | null = null;
	for (let n = 0; n < RUN.starts && starts.length; n++) {
		const [start] = starts.splice(rng.int(0, starts.length - 1), 1);
		const reached = flood(floor, start!.p);
		const ends = edge.filter(({ p }) => (reached.get(p)?.far ?? 0) >= RUN.length[0] && gap(p, start!.p) >= RUN.length[0] * 0.7);
		for (let i = 0; i < 12 && ends.length; i++) {
			const end = ends.splice(rng.int(0, ends.length - 1), 1)[0]!;
			const way: Spot[] = [];
			for (let p: Spot | null = end.p; p; p = reached.get(p)!.back) way.unshift(p);
			const path = pull(floor, way);
			const pass = nearest(path, heir);
			const length = lengthOf(path);
			if (pass < RUN.pass[0] || pass > RUN.pass[1] || length < RUN.length[0] || length > RUN.length[1]) continue;
			const score = Math.abs(pass - RUN.best) + rng.next() * 0.5;
			if (!best || score < best.score) best = { route: { from: start!.from, to: end.from, path }, score };
		}
	}
	return best?.route ?? null;
}

import type { RoomStateId } from '@core/types';
import type { PropKind, RoomDef } from '../types';

/**
 * A walk grid for river set B's tests (#268, #276), as in the forest set tests: a cell is open
 * if a 0.4 m circle there touches no wall, solid block or unbroken prop, and the heir falls once
 * their centre is 0.3 m into a hole. On top, dashes: from open floor, a straight 3 m dash (the
 * heir's covers about 3.4 m) over holes lands on the first open cell past them. A test fixture:
 * the game never imports it.
 */

const HEIR = 0.4;
const CELL = 0.1;
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
export const BREAKABLE = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'rotten-log', 'cracked-wall']);
export const CHESTS = new Set<PropKind>(['chest', 'hidden-chest']);
export const LOOT_KINDS = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'chest', 'hidden-chest']);
/** Footprint half-sizes, unrotated (x, z). */
const PROP_HALF: Partial<Record<PropKind, [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	chest: [0.5, 0.35],
	'hidden-chest': [0.5, 0.35],
	shrine: [0.6, 0.6],
	'cracked-wall': [1.5, 0.3],
};
/** Close enough to open a chest (interact radius 1.4 m), measured from the chest's centre. */
export const CHEST_REACH = 1.2;
const DASH = 3;
const DIRS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
	[Math.SQRT1_2, Math.SQRT1_2],
	[Math.SQRT1_2, -Math.SQRT1_2],
	[-Math.SQRT1_2, Math.SQRT1_2],
	[-Math.SQRT1_2, -Math.SQRT1_2],
] as const;

export interface Walk {
	/** Breakables are gone. */
	breaking?: boolean;
	/** For `reaches`: dashes allowed. */
	dashing?: boolean;
}

export type Point = { x: number; z: number };

const enum Cell {
	Blocked = 0,
	Open = 1,
	Hole = 2,
}

export function grid(room: RoomDef, stateId: RoomStateId = 'base', opts: Walk = {}) {
	const state = room.states[stateId]!;
	const { width, depth } = room.size;
	const nx = Math.round(width / CELL);
	const nz = Math.round(depth / CELL);
	const toX = (i: number) => -width / 2 + (i + 0.5) * CELL;
	const toZ = (j: number) => -depth / 2 + (j + 0.5) * CELL;
	const rects: { x: number; z: number; hw: number; hd: number }[] = [];
	for (const b of state.blocks) if (SOLID.has(b.kind)) rects.push({ x: b.x, z: b.z, hw: b.w / 2 + HEIR, hd: b.d / 2 + HEIR });
	for (const p of state.props) {
		if (opts.breaking && BREAKABLE.has(p.kind)) continue;
		const half = PROP_HALF[p.kind];
		if (!half) continue;
		const turned = Math.abs(Math.sin(p.rotation ?? 0)) > 0.5;
		const [hw, hd] = turned ? [half[1], half[0]] : half;
		rects.push({ x: p.x, z: p.z, hw: hw + HEIR, hd: hd + HEIR });
	}
	const gaps = state.blocks.filter((b) => b.kind === 'gap');
	const inGap = (x: number, z: number) => gaps.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);
	// Touching gaps are one hole, as in world/build.
	const fallen = (x: number, z: number) => [-0.3, 0, 0.3].every((dx) => [-0.3, 0, 0.3].every((dz) => inGap(x + dx, z + dz)));
	const edge = 0.25 + HEIR;
	const kind = (x: number, z: number): Cell => {
		if (Math.abs(x) >= width / 2 - edge || Math.abs(z) >= depth / 2 - edge) return Cell.Blocked;
		if (rects.some((r) => Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd)) return Cell.Blocked;
		return fallen(x, z) ? Cell.Hole : Cell.Open;
	};
	const cells = new Uint8Array(nx * nz);
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells[j * nx + i] = kind(toX(i), toZ(j));
	const index = (x: number, z: number) => {
		const i = Math.floor((x + width / 2) / CELL);
		const j = Math.floor((z + depth / 2) / CELL);
		return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1;
	};
	const walkNeighbours = (c: number): number[] => {
		const i = c % nx;
		return [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx].filter((n) => n >= 0 && n < cells.length && cells[n] === Cell.Open);
	};
	/** Open cells one dash from `c`: the first open cell past a run of holes, within reach. */
	const dashLandings = (c: number): number[] => {
		const out: number[] = [];
		const x0 = toX(c % nx);
		const z0 = toZ(Math.floor(c / nx));
		for (const [dx, dz] of DIRS) {
			let crossed = false;
			for (let s = CELL; s <= DASH; s += CELL) {
				const n = index(x0 + dx * s, z0 + dz * s);
				if (n < 0 || cells[n] === Cell.Blocked) break;
				if (cells[n] === Cell.Hole) crossed = true;
				else if (crossed) {
					out.push(n);
					break;
				}
			}
		}
		return out;
	};
	/** Fewest dashes from (x, z) to every cell (255: out of reach). Walking is free. */
	const dashes = (x: number, z: number): Uint8Array => {
		const cost = new Uint8Array(nx * nz).fill(255);
		const start = index(x, z);
		if (start < 0 || cells[start] !== Cell.Open) return cost;
		cost[start] = 0;
		let layer = [start];
		for (let n = 0; layer.length && n < 20; n++) {
			// Everything this many dashes away on foot, then where one more dash lands from there.
			const reached = [...layer];
			const stack = [...layer];
			while (stack.length) {
				for (const m of walkNeighbours(stack.pop()!)) {
					if (cost[m]! > n) {
						cost[m] = n;
						stack.push(m);
						reached.push(m);
					}
				}
			}
			const next: number[] = [];
			for (const c of reached) {
				for (const m of dashLandings(c)) {
					if (cost[m]! > n + 1) {
						cost[m] = n + 1;
						next.push(m);
					}
				}
			}
			layer = next;
		}
		return cost;
	};
	/** Fewest dashes from (x, z) to a cell within `r` of `to` (Infinity: out of reach). */
	const dashesTo = (from: Point, to: Point, r = 0.3): number => {
		const cost = dashes(from.x, from.z);
		let best = Infinity;
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) {
				const c = cost[j * nx + i]!;
				if (c < best && Math.hypot(toX(i) - to.x, toZ(j) - to.z) <= r) best = c;
			}
		}
		return best === 255 ? Infinity : best;
	};
	/** On-foot regions: connected open floor, and how many there are. */
	const regions = (): number => {
		const seen = new Uint8Array(nx * nz);
		let count = 0;
		for (let c = 0; c < cells.length; c++) {
			if (cells[c] !== Cell.Open || seen[c]) continue;
			count++;
			const stack = [c];
			seen[c] = 1;
			while (stack.length) {
				for (const n of walkNeighbours(stack.pop()!)) {
					if (seen[n]) continue;
					seen[n] = 1;
					stack.push(n);
				}
			}
		}
		return count;
	};
	return { dashesTo, regions, isOpen: (x: number, z: number) => cells[index(x, z)] === Cell.Open };
}

/** Where the heir arrives through a door: 1.5 m inside it (world/geometry's arrivalPoint). */
export function arrival(room: RoomDef, doorId: string): Point {
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

/** Fewest dashes from a door's arrival point to within `reach` of `to`. Infinity when out of reach. */
export function dashesFrom(room: RoomDef, stateId: RoomStateId, door: string, to: Point, opts: Walk = {}, reach = 0.3): number {
	return grid(room, stateId, opts).dashesTo(arrival(room, door), to, reach);
}

/** Whether a door's arrival point reaches within `reach` of `to`; on foot unless `dashing`. */
export function reaches(room: RoomDef, door: string, to: Point, opts: Walk = {}, reach = 0.3, stateId: RoomStateId = 'base'): boolean {
	const n = dashesFrom(room, stateId, door, to, { breaking: opts.breaking }, reach);
	return opts.dashing ? Number.isFinite(n) : n === 0;
}

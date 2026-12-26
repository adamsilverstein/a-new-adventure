import type { Rect } from '../ground';

/**
 * What the ground is like at each point of a room: how worn, muddy, shaded and
 * overgrown. Pure data on a grid, worked out once on room entry from the room's
 * layout and seed. The ground's colours and the grass both read it, so grass
 * thins exactly where the earth shows.
 */

export interface Exit {
	/** Just inside the opening. */
	x: number;
	z: number;
	/** The opening itself, where the way runs out of the room. */
	door: { x: number; z: number };
	/** How trodden the way to it is, 0 to 1: less for a barred door. */
	use: number;
}

export interface FieldLayout {
	w: number;
	d: number;
	seed: number;
	exits: readonly Exit[];
	/** Other places people walk to: the heir's start, a chest, a well. */
	stops?: readonly { x: number; z: number }[];
	/** Blocks nobody walks through. */
	solids: readonly Rect[];
	/** Trees among the solids, or beside them: these cast shade and drop leaves. */
	trees?: readonly Rect[];
	/** Drops: pits and open water. Paths go round where they can. */
	holes?: readonly Rect[];
	/** Shallows. */
	shallows?: readonly Rect[];
	/** Boards over a drop, walked on but never grown over. */
	decks?: readonly Rect[];
	/** Patches trodden bare: round a fire, a doorstep. */
	worn?: readonly { x: number; z: number; r: number }[];
	/** Places to keep grass off: props, markers, villagers. */
	clear?: readonly { x: number; z: number; r: number }[];
	/** Whether the banks are wet earth (a river) or dry (a collapsed floor). */
	wet?: boolean;
}

/** Grid spacing, metres. */
export const FIELD_CELL = 0.25;
/** Half-width of a path's bare middle, metres. */
const PATH_HALF = 0.72;
/** Grid spacing for finding the way between exits. */
const ROUTE_CELL = 0.5;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp01((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};

/** Hash of a grid point to [0, 1). */
export function hash2(x: number, z: number, seed: number): number {
	let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Run work that can stop part way right to its end. */
export function finish<T>(work: Generator<void, T>): T {
	for (;;) {
		const step = work.next();
		if (step.done) return step.value;
	}
}

/** Value noise in [0, 1] with features about `scale` metres across. */
export function noise2(x: number, z: number, scale: number, seed: number): number {
	const fx = x / scale + 512;
	const fz = z / scale + 512;
	const ix = Math.floor(fx);
	const iz = Math.floor(fz);
	const u = fx - ix;
	const v = fz - iz;
	const su = u * u * (3 - 2 * u);
	const sv = v * v * (3 - 2 * v);
	const a = hash2(ix, iz, seed);
	const b = hash2(ix + 1, iz, seed);
	const c = hash2(ix, iz + 1, seed);
	const d = hash2(ix + 1, iz + 1, seed);
	return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

export type Channel = 'wear' | 'mud' | 'shade' | 'edge' | 'grow';

export class GroundField {
	readonly cols: number;
	readonly rows: number;
	readonly x0: number;
	readonly z0: number;
	/** 0 untouched to 1 bare earth. */
	readonly wear: Float32Array;
	/** 1 at the water's edge, dying away over a metre. */
	readonly mud: Float32Array;
	/** 1 under a tree. */
	readonly shade: Float32Array;
	/** 1 along walls and the feet of things, where nobody treads. */
	readonly edge: Float32Array;
	/** How much grass may grow, 0 to 1. 0 on paths, boards, water and round anything the heir uses. */
	readonly grow: Float32Array;

	constructor(
		readonly w: number,
		readonly d: number,
		readonly seed: number,
	) {
		this.cols = Math.ceil(w / FIELD_CELL) + 1;
		this.rows = Math.ceil(d / FIELD_CELL) + 1;
		this.x0 = -w / 2;
		this.z0 = -d / 2;
		const n = this.cols * this.rows;
		this.wear = new Float32Array(n);
		this.mud = new Float32Array(n);
		this.shade = new Float32Array(n);
		this.edge = new Float32Array(n);
		this.grow = new Float32Array(n).fill(1);
	}

	/** A channel at a point, blended between grid points; past the room's edge it holds. */
	at(channel: Channel, x: number, z: number): number {
		const g = this[channel];
		const fx = Math.min(this.cols - 1.001, Math.max(0, (x - this.x0) / FIELD_CELL));
		const fz = Math.min(this.rows - 1.001, Math.max(0, (z - this.z0) / FIELD_CELL));
		const i = Math.floor(fx);
		const j = Math.floor(fz);
		const u = fx - i;
		const v = fz - j;
		const k = j * this.cols + i;
		return (g[k]! * (1 - u) + g[k + 1]! * u) * (1 - v) + (g[k + this.cols]! * (1 - u) + g[k + this.cols + 1]! * u) * v;
	}

	/** Visit the grid points within `reach` of a rectangle with their distance to it (0 inside). */
	near(r: Rect, reach: number, visit: (k: number, dist: number, x: number, z: number) => void): void {
		const i0 = Math.max(0, Math.ceil((r.x - r.w / 2 - reach - this.x0) / FIELD_CELL));
		const i1 = Math.min(this.cols - 1, Math.floor((r.x + r.w / 2 + reach - this.x0) / FIELD_CELL));
		const j0 = Math.max(0, Math.ceil((r.z - r.d / 2 - reach - this.z0) / FIELD_CELL));
		const j1 = Math.min(this.rows - 1, Math.floor((r.z + r.d / 2 + reach - this.z0) / FIELD_CELL));
		for (let j = j0; j <= j1; j++) {
			const z = this.z0 + j * FIELD_CELL;
			const dz = Math.max(0, Math.abs(z - r.z) - r.d / 2);
			for (let i = i0; i <= i1; i++) {
				const x = this.x0 + i * FIELD_CELL;
				const dx = Math.max(0, Math.abs(x - r.x) - r.w / 2);
				const dist = dx === 0 ? dz : dz === 0 ? dx : Math.hypot(dx, dz);
				if (dist <= reach) visit(j * this.cols + i, dist, x, z);
			}
		}
	}
}

type Point = { x: number; z: number };

/**
 * The trodden ways of a room, as smoothed lines: each exit and stop joined to
 * the ways already there by the easiest route, so paths fork and merge as real
 * ones do instead of crossing at a hub.
 */
export const pathLines = (l: FieldLayout): { points: Point[]; use: number }[] => finish(findPaths(l));

function* findPaths(l: FieldLayout): Generator<void, { points: Point[]; use: number }[]> {
	const cols = Math.max(2, Math.round(l.w / ROUTE_CELL));
	const rows = Math.max(2, Math.round(l.d / ROUTE_CELL));
	const cx = (i: number) => -l.w / 2 + ((i + 0.5) * l.w) / cols;
	const cz = (j: number) => -l.d / 2 + ((j + 0.5) * l.d) / rows;
	const cellOf = (p: Point) => {
		const i = Math.min(cols - 1, Math.max(0, Math.floor(((p.x + l.w / 2) / l.w) * cols)));
		const j = Math.min(rows - 1, Math.max(0, Math.floor(((p.z + l.d / 2) / l.d) * rows)));
		return j * cols + i;
	};
	const n = cols * rows;
	const cost = new Float32Array(n);
	for (let j = 0; j < rows; j++) {
		for (let i = 0; i < cols; i++) {
			const x = cx(i);
			const z = cz(j);
			// Wandering ground, and nobody hugs a wall.
			const rim = Math.min(l.w / 2 - Math.abs(x), l.d / 2 - Math.abs(z));
			let c = 1 + noise2(x, z, 3.2, l.seed + 5) * 1.6 + (rim < 1.2 ? 1.2 : 0);
			const within = (r: Rect, by: number) => Math.abs(x - r.x) < r.w / 2 + by && Math.abs(z - r.z) < r.d / 2 + by;
			if (l.holes?.some((r) => within(r, 0.3))) c += 9;
			else if (l.shallows?.some((r) => within(r, 0.3))) c += 2.5;
			if (l.decks?.some((r) => within(r, 0))) c = 1;
			if (l.solids.some((r) => within(r, 0.25))) c = 60;
			else if (l.solids.some((r) => within(r, 0.9))) c += 1.5;
			cost[j * cols + i] = c;
		}
		if (j % 2) yield;
	}
	const goals = [...l.exits.map((e) => ({ x: e.x, z: e.z, use: e.use })), ...(l.stops ?? []).map((s) => ({ ...s, use: 0.7 }))].sort((a, b) => b.use - a.use);
	if (goals.length === 0) return [];
	// A lone way in leads to the middle of the room.
	if (goals.length === 1) goals.push({ x: 0, z: 0, use: goals[0]!.use });
	const onPath = new Set<number>([cellOf(goals[0]!)]);
	const lines: { points: Point[]; use: number }[] = [];
	const dist = new Float32Array(n);
	const from = new Int32Array(n);
	for (const goal of goals.slice(1)) {
		dist.fill(Infinity);
		from.fill(-1);
		const heap = new Heap(dist);
		for (const c of onPath) {
			dist[c] = 0;
			heap.push(c);
		}
		const end = cellOf(goal);
		for (let n = 1; heap.size; n++) {
			if (n % 128 === 0) yield;
			const c = heap.pop();
			if (c === end) break;
			const i = c % cols;
			const j = (c - i) / cols;
			for (let dj = -1; dj <= 1; dj++) {
				for (let di = -1; di <= 1; di++) {
					if ((!di && !dj) || i + di < 0 || i + di >= cols || j + dj < 0 || j + dj >= rows) continue;
					const t = c + dj * cols + di;
					const next = dist[c]! + (di && dj ? 1.414 : 1) * (cost[c]! + cost[t]!) * 0.5;
					if (next < dist[t]!) {
						dist[t] = next;
						from[t] = c;
						heap.push(t);
					}
				}
			}
		}
		const points: Point[] = [{ x: goal.x, z: goal.z }];
		for (let c = end; c >= 0; c = from[c]!) {
			onPath.add(c);
			points.push({ x: cx(c % cols), z: cz(Math.floor(c / cols)) });
		}
		lines.push({ points: rounded(points), use: goal.use });
		yield;
	}
	for (const e of l.exits) lines.push({ points: [{ x: e.x, z: e.z }, e.door], use: e.use });
	return lines;
}

/** Every third point, then corners cut twice: the grid's staircase becomes a bend. */
function rounded(points: Point[]): Point[] {
	let p = points.filter((_, i) => i % 3 === 0 || i === points.length - 1);
	for (let k = 0; k < 2; k++) {
		const out: Point[] = [p[0]!];
		for (let i = 0; i < p.length - 1; i++) {
			const [a, b] = [p[i]!, p[i + 1]!];
			out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
		}
		out.push(p[p.length - 1]!);
		p = out;
	}
	return p;
}

/** A small binary heap of cells by distance, with stale entries left in. */
class Heap {
	private readonly items: number[] = [];
	private readonly keys: number[] = [];

	constructor(private readonly dist: Float32Array) {}

	get size(): number {
		return this.items.length;
	}

	push(cell: number): void {
		const key = this.dist[cell]!;
		let i = this.items.length;
		this.items.push(cell);
		this.keys.push(key);
		while (i > 0) {
			const up = (i - 1) >> 1;
			if (this.keys[up]! <= key) break;
			this.swap(i, up);
			i = up;
		}
	}

	pop(): number {
		const top = this.items[0]!;
		const last = this.items.pop()!;
		const key = this.keys.pop()!;
		if (this.items.length) {
			this.items[0] = last;
			this.keys[0] = key;
			for (let i = 0; ; ) {
				const l = i * 2 + 1;
				if (l >= this.items.length) break;
				const c = l + 1 < this.items.length && this.keys[l + 1]! < this.keys[l]! ? l + 1 : l;
				if (this.keys[c]! >= this.keys[i]!) break;
				this.swap(i, c);
				i = c;
			}
		}
		return top;
	}

	private swap(a: number, b: number): void {
		[this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
		[this.keys[a], this.keys[b]] = [this.keys[b]!, this.keys[a]!];
	}
}

export const groundField = (l: FieldLayout): GroundField => finish(workField(l));

/** The field a step at a time, for a room not yet entered. The same field however it is split. */
export function* workField(l: FieldLayout): Generator<void, GroundField> {
	const f = new GroundField(l.w, l.d, l.seed);
	const { seed } = l;
	// How far each cell is from a path first, so a cell many short segments pass is only roughened once.
	const away = new Float64Array(f.wear.length);
	for (const { points, use } of yield* findPaths(l)) {
		away.fill(Infinity);
		for (let i = 0; i < points.length - 1; i++) {
			const a = points[i]!;
			const b = points[i + 1]!;
			const dx = b.x - a.x;
			const dz = b.z - a.z;
			const len = dx * dx + dz * dz || 1;
			f.near({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: Math.abs(dx), d: Math.abs(dz) }, 2.1, (k, _d, x, z) => {
				const t = clamp01(((x - a.x) * dx + (z - a.z) * dz) / len);
				const dist = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
				if (dist < away[k]!) away[k] = dist;
			});
			if (i % 16 === 15) yield;
		}
		for (let k = 0; k < away.length; k++) {
			if (k % 1024 === 0) yield;
			if (away[k] === Infinity) continue;
			const x = f.x0 + (k % f.cols) * FIELD_CELL;
			const z = f.z0 + Math.floor(k / f.cols) * FIELD_CELL;
			// Wider here, narrower there, with ragged sides.
			const half = PATH_HALF * (0.75 + noise2(x, z, 2.4, seed + 11) * 0.6);
			const v = use * (1 - smooth(half * 0.55, half + 0.95, away[k]! + (noise2(x, z, 0.8, seed + 12) - 0.5) * 0.5));
			if (v > f.wear[k]!) f.wear[k] = v;
		}
		yield;
	}
	for (const s of l.worn ?? []) {
		yield;
		f.near({ x: s.x, z: s.z, w: 0, d: 0 }, s.r * 1.5, (k, dist, x, z) => {
			const v = 0.9 * (1 - smooth(s.r * 0.5, s.r * 1.4, dist + (noise2(x, z, 0.8, seed + 13) - 0.5) * 0.7));
			if (v > f.wear[k]!) f.wear[k] = v;
		});
	}
	for (const r of l.trees ?? []) {
		yield;
		const reach = 1.5 + Math.min(1, Math.max(r.w, r.d) * 0.25);
		f.near(r, reach, (k, dist, x, z) => {
			const v = 1 - smooth(0.2, reach, dist + (noise2(x, z, 1.1, seed + 14) - 0.5) * 0.9);
			if (v > f.shade[k]!) f.shade[k] = v;
		});
	}
	for (const r of l.solids) f.near(r, 0.9, (k, dist) => (f.edge[k] = Math.max(f.edge[k]!, 1 - dist / 0.9)));
	yield;
	for (let j = 0; j < f.rows; j++) {
		for (let i = 0; i < f.cols; i++) {
			const x = f.x0 + i * FIELD_CELL;
			const z = f.z0 + j * FIELD_CELL;
			const rim = Math.min(l.w / 2 - Math.abs(x), l.d / 2 - Math.abs(z)) + (noise2(x, z, 1.6, seed + 15) - 0.5) * 0.8;
			const k = j * f.cols + i;
			f.edge[k] = Math.max(f.edge[k]!, 1 - smooth(0.2, 1.7, rim));
		}
		if (j % 8 === 7) yield;
	}
	yield;
	const wetness = l.wet ? 1 : 0.55;
	for (const r of [...(l.holes ?? []), ...(l.shallows ?? [])]) {
		yield;
		f.near(r, 1, (k, dist, x, z) => {
			const v = wetness * (1 - smooth(0.05, 0.95, dist + (noise2(x, z, 0.9, seed + 16) - 0.4) * 0.9));
			if (v > f.mud[k]!) f.mud[k] = v;
			if (dist < 0.16) f.grow[k] = 0;
		});
	}
	for (const r of l.decks ?? []) f.near(r, 0.3, (k) => (f.grow[k] = 0));
	for (const r of l.solids) f.near(r, 0.08, (k) => (f.grow[k] = 0));
	for (const c of l.clear ?? []) {
		f.near({ x: c.x, z: c.z, w: 0, d: 0 }, c.r + 0.35, (k, dist) => {
			f.grow[k] = Math.min(f.grow[k]!, smooth(c.r, c.r + 0.35, dist));
		});
	}
	yield;
	// Bare earth and mud grow little: the last of the grass gives out before the path does.
	for (let k = 0; k < f.grow.length; k++) f.grow[k] = f.grow[k]! * (1 - smooth(0.22, 0.6, f.wear[k]!)) * (1 - 0.85 * smooth(0.35, 0.75, f.mud[k]!));
	return f;
}

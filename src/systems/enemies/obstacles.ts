import type { BlockDef, RoomDef, RoomStateDef } from '../world/rooms';

interface Box {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
	/** Tall enough to stop projectiles. */
	solid: boolean;
}

/** A bramble prop: enemies push through it, slowly (#147). */
interface Patch {
	/** The prop id. */
	id: string;
	x: number;
	z: number;
}

/** The room as enemies see it: bounds, axis-aligned boxes they walk around, and brambles that slow them. */
export interface Obstacles {
	halfWidth: number;
	halfDepth: number;
	boxes: Box[];
	brambles: Patch[];
}

/** A bramble's footprint radius, as world/ builds it. */
export const BRAMBLE_RADIUS = 0.5;
/** Share of its step an enemy makes while pushing through a bramble. */
export const BRAMBLE_SLOW = 0.35;

/** Blocks enemies won't walk into. Gaps too: enemies can't dash, so they stay out of holes. */
const WALK_BLOCKERS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'tree', 'platform', 'rubble', 'gap']);
const SHOT_BLOCKERS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'tree']);

/** `cleared`: prop ids already broken this kingdom, whose brambles are gone. */
export function buildObstacles(
	room: Pick<RoomDef, 'size'>,
	state: Pick<RoomStateDef, 'blocks'> & Partial<Pick<RoomStateDef, 'props'>>,
	cleared: readonly string[] = [],
): Obstacles {
	return {
		halfWidth: room.size.width / 2,
		halfDepth: room.size.depth / 2,
		boxes: state.blocks
			.filter((b) => WALK_BLOCKERS.has(b.kind))
			.map((b) => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2, solid: SHOT_BLOCKERS.has(b.kind) })),
		brambles: (state.props ?? []).filter((p) => p.kind === 'bramble' && !cleared.includes(p.id)).map((p) => ({ id: p.id, x: p.x, z: p.z })),
	};
}

/** Whether a body of radius `r` at (x, z) is pushing through a bramble. */
export function inBramble(o: Obstacles, x: number, z: number, r: number): boolean {
	return o.brambles.some((b) => Math.hypot(x - b.x, z - b.z) < BRAMBLE_RADIUS + r * 0.5);
}

/** A bramble was broken: it no longer slows anyone. `id` may be the prop id or combat's `room:prop`. */
export function clearBramble(o: Obstacles, id: string): void {
	const propId = id.slice(id.lastIndexOf(':') + 1);
	o.brambles = o.brambles.filter((b) => b.id !== propId);
}

/** Push a circle out of every box and back inside the room. */
export function resolveCircle(o: Obstacles, x: number, z: number, r: number): { x: number; z: number } {
	for (const b of o.boxes) {
		const cx = Math.min(Math.max(x, b.minX), b.maxX);
		const cz = Math.min(Math.max(z, b.minZ), b.maxZ);
		const dx = x - cx;
		const dz = z - cz;
		const d2 = dx * dx + dz * dz;
		if (d2 >= r * r) continue;
		if (d2 > 1e-9) {
			const d = Math.sqrt(d2);
			x = cx + (dx / d) * r;
			z = cz + (dz / d) * r;
		} else {
			// Centre inside the box: leave by the nearest face.
			const exits = [x - b.minX + r, b.maxX - x + r, z - b.minZ + r, b.maxZ - z + r];
			const i = exits.indexOf(Math.min(...exits));
			if (i === 0) x = b.minX - r;
			else if (i === 1) x = b.maxX + r;
			else if (i === 2) z = b.minZ - r;
			else z = b.maxZ + r;
		}
	}
	return {
		x: Math.min(Math.max(x, -o.halfWidth + r), o.halfWidth - r),
		z: Math.min(Math.max(z, -o.halfDepth + r), o.halfDepth - r),
	};
}

/** A walk round blocks along a grid path, kept between steps so a chaser commits to a route. */
export interface Detour {
	/** Waypoints still to reach, nearest first. Empty: the goal can't be reached from here. */
	path: { x: number; z: number }[];
	/** Where the goal was when the path was planned. */
	goal: { x: number; z: number };
	/** Steps left before planning again. */
	ttl: number;
}

/** Grid spacing for chaser paths, in metres. */
const CELL = 0.25;
/** Steps a planned path is followed before it is planned again. */
const REPLAN_STEPS = 30;
/** How far the goal may move, in metres, before the path is planned again. */
const REPLAN_DRIFT = 1;

/**
 * Share of the body radius the grid and straight-walk checks keep clear of boxes. A little under
 * the full radius resolveCircle pushes out to, so a path squeezes through a gap a body just fits
 * (the push-out lets it brush both sides) and a body pressed flush against a face isn't boxed in.
 */
const WALK_SLACK = 0.9;

/**
 * Which cells a body of one radius can stand in, built once per Obstacles (each room entry) and
 * radius. `part` labels connected free cells, so an unreachable goal is known without a search.
 * The rest is A* scratch, reused between plans: a cell's `cost` and `came` are current only when
 * its `seen` stamp is this plan's, and it is closed when `closed` is.
 */
interface Grid {
	cols: number;
	rows: number;
	free: Uint8Array;
	/** Connected part per cell, -1 where blocked. */
	part: Int32Array;
	cost: Float32Array;
	came: Int32Array;
	seen: Uint32Array;
	closed: Uint32Array;
	stamp: number;
	/** Binary heap of open cells by f, grown on demand (cells can be pushed more than once). */
	heapCell: Int32Array;
	heapF: Float64Array;
}

const grids = new WeakMap<Obstacles, Map<number, Grid>>();

function overlapsBox(o: Obstacles, x: number, z: number, r: number): boolean {
	for (const b of o.boxes) {
		const dx = x - Math.min(Math.max(x, b.minX), b.maxX);
		const dz = z - Math.min(Math.max(z, b.minZ), b.maxZ);
		if (dx * dx + dz * dz < r * r) return true;
	}
	return false;
}

function gridFor(o: Obstacles, r: number): Grid {
	let byRadius = grids.get(o);
	if (!byRadius) grids.set(o, (byRadius = new Map()));
	let g = byRadius.get(r);
	if (g) return g;
	const cols = Math.max(1, Math.round((o.halfWidth * 2) / CELL));
	const rows = Math.max(1, Math.round((o.halfDepth * 2) / CELL));
	const n = cols * rows;
	const free = new Uint8Array(n);
	const keep = r * WALK_SLACK;
	for (let i = 0; i < n; i++) {
		const x = cellX(o, cols, i);
		const z = cellZ(o, cols, i);
		const inside = Math.abs(x) <= o.halfWidth - keep && Math.abs(z) <= o.halfDepth - keep;
		free[i] = inside && !overlapsBox(o, x, z, keep) ? 1 : 0;
	}
	g = {
		cols,
		rows,
		free,
		part: labelParts(free, cols, rows),
		cost: new Float32Array(n),
		came: new Int32Array(n),
		seen: new Uint32Array(n),
		closed: new Uint32Array(n),
		stamp: 0,
		heapCell: new Int32Array(Math.max(16, n >> 2)),
		heapF: new Float64Array(Math.max(16, n >> 2)),
	};
	byRadius.set(r, g);
	return g;
}

/**
 * Flood-fill free cells into connected parts, 4-way. A* moves 8-way but never cuts a corner,
 * so a diagonal step always has a 4-way route beside it: the parts match what A* can reach.
 */
function labelParts(free: Uint8Array, cols: number, rows: number): Int32Array {
	const part = new Int32Array(free.length).fill(-1);
	const queue = new Int32Array(free.length);
	let next = 0;
	for (let s = 0; s < free.length; s++) {
		if (!free[s] || part[s]! >= 0) continue;
		let head = 0;
		let tail = 0;
		queue[tail++] = s;
		part[s] = next;
		const visit = (j: number) => {
			if (!free[j] || part[j] !== -1) return;
			part[j] = next;
			queue[tail++] = j;
		};
		while (head < tail) {
			const i = queue[head++]!;
			const x = i % cols;
			const z = (i - x) / cols;
			if (x > 0) visit(i - 1);
			if (x < cols - 1) visit(i + 1);
			if (z > 0) visit(i - cols);
			if (z < rows - 1) visit(i + cols);
		}
		next++;
	}
	return part;
}

function cellX(o: Obstacles, cols: number, i: number): number {
	return -o.halfWidth + ((i % cols) + 0.5) * CELL;
}

function cellZ(o: Obstacles, cols: number, i: number): number {
	return -o.halfDepth + (Math.floor(i / cols) + 0.5) * CELL;
}

function cellAt(o: Obstacles, g: Grid, x: number, z: number): number {
	const cx = Math.min(g.cols - 1, Math.max(0, Math.floor((x + o.halfWidth) / CELL)));
	const cz = Math.min(g.rows - 1, Math.max(0, Math.floor((z + o.halfDepth) / CELL)));
	return cz * g.cols + cx;
}

/** The free cell nearest (x, z), searching a few rings out; -1 if none. */
function nearestFree(o: Obstacles, g: Grid, x: number, z: number): number {
	const home = cellAt(o, g, x, z);
	if (g.free[home]) return home;
	const hx = home % g.cols;
	const hz = Math.floor(home / g.cols);
	let best = -1;
	let bestD = Infinity;
	for (let ring = 1; ring <= 4 && best < 0; ring++) {
		for (let dz = -ring; dz <= ring; dz++) {
			for (let dx = -ring; dx <= ring; dx++) {
				if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
				const cx = hx + dx;
				const cz = hz + dz;
				if (cx < 0 || cz < 0 || cx >= g.cols || cz >= g.rows) continue;
				const i = cz * g.cols + cx;
				if (!g.free[i]) continue;
				const d = Math.hypot(cellX(o, g.cols, i) - x, cellZ(o, g.cols, i) - z);
				if (d < bestD) [best, bestD] = [i, d];
			}
		}
	}
	return best;
}

/** A* over the grid, 8-way without cutting corners. Cell indices from start to goal, or null. */
function findPath(g: Grid, start: number, goal: number): number[] | null {
	if (g.part[start] !== g.part[goal]) return null;
	const { cols, rows, free, cost, came, seen, closed } = g;
	// A fresh stamp invalidates every cell's scratch at once; on wrap, clear the stamps.
	if (++g.stamp === 0xffffffff) {
		seen.fill(0);
		closed.fill(0);
		g.stamp = 1;
	}
	const stamp = g.stamp;
	const gx = goal % cols;
	const gz = Math.floor(goal / cols);
	const h = (i: number) => {
		const dx = Math.abs((i % cols) - gx);
		const dz = Math.abs(Math.floor(i / cols) - gz);
		return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
	};
	let size = 0;
	const push = (f: number, cell: number) => {
		if (size === g.heapCell.length) {
			const cells = new Int32Array(size * 2);
			const fs = new Float64Array(size * 2);
			cells.set(g.heapCell);
			fs.set(g.heapF);
			g.heapCell = cells;
			g.heapF = fs;
		}
		const hc = g.heapCell;
		const hf = g.heapF;
		let k = size++;
		while (k > 0) {
			const p = (k - 1) >> 1;
			if (hf[p]! <= f) break;
			hc[k] = hc[p]!;
			hf[k] = hf[p]!;
			k = p;
		}
		hc[k] = cell;
		hf[k] = f;
	};
	const pop = (): number => {
		const hc = g.heapCell;
		const hf = g.heapF;
		const top = hc[0]!;
		size--;
		if (size > 0) {
			const cell = hc[size]!;
			const f = hf[size]!;
			let k = 0;
			for (;;) {
				const l = 2 * k + 1;
				if (l >= size) break;
				const m = l + 1 < size && hf[l + 1]! < hf[l]! ? l + 1 : l;
				if (hf[m]! >= f) break;
				hc[k] = hc[m]!;
				hf[k] = hf[m]!;
				k = m;
			}
			hc[k] = cell;
			hf[k] = f;
		}
		return top;
	};
	seen[start] = stamp;
	cost[start] = 0;
	came[start] = -1;
	push(h(start), start);
	while (size > 0) {
		const i = pop();
		if (closed[i] === stamp) continue;
		if (i === goal) {
			const path = [i];
			for (let k = came[i]!; k >= 0; k = came[k]!) path.push(k);
			return path.reverse();
		}
		closed[i] = stamp;
		const ix = i % cols;
		const iz = (i - ix) / cols;
		for (let dz = -1; dz <= 1; dz++) {
			for (let dx = -1; dx <= 1; dx++) {
				if (!dx && !dz) continue;
				const nx = ix + dx;
				const nz = iz + dz;
				if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
				const j = nz * cols + nx;
				if (!free[j] || closed[j] === stamp) continue;
				if (dx && dz && (!free[iz * cols + nx] || !free[nz * cols + ix])) continue;
				const c = cost[i]! + (dx && dz ? Math.SQRT2 : 1);
				if (seen[j] === stamp && c >= cost[j]!) continue;
				seen[j] = stamp;
				cost[j] = c;
				came[j] = i;
				push(c + h(j), j);
			}
		}
	}
	return null;
}

/** Whether the segment from `a` to `b` passes through box `i` grown by `r` (slab test). */
function crosses(o: Obstacles, i: number, a: { x: number; z: number }, b: { x: number; z: number }, r: number): boolean {
	const box = o.boxes[i]!;
	let t0 = 0;
	let t1 = 1;
	for (const [p, d, lo, hi] of [
		[a.x, b.x - a.x, box.minX - r, box.maxX + r],
		[a.z, b.z - a.z, box.minZ - r, box.maxZ + r],
	] as const) {
		if (Math.abs(d) < 1e-9) {
			if (p < lo || p > hi) return false;
			continue;
		}
		const ta = (lo - p) / d;
		const tb = (hi - p) / d;
		t0 = Math.max(t0, Math.min(ta, tb));
		t1 = Math.min(t1, Math.max(ta, tb));
		if (t0 > t1) return false;
	}
	return true;
}

/** Whether a body of radius `r` can walk straight from `a` to `b` without touching a box. */
function clearWalk(o: Obstacles, a: { x: number; z: number }, b: { x: number; z: number }, r: number): boolean {
	for (let i = 0; i < o.boxes.length; i++) if (crosses(o, i, a, b, r)) return false;
	return true;
}

/** Plan a path of waypoints from `from` to `goal`, or an empty one if the goal can't be reached. */
function plan(o: Obstacles, from: { x: number; z: number }, goal: { x: number; z: number }, r: number): Detour {
	const g = gridFor(o, r);
	const goalCell = nearestFree(o, g, goal.x, goal.z);
	const start = nearestFree(o, g, from.x, from.z);
	const cells = start >= 0 && goalCell >= 0 ? findPath(g, start, goalCell) : null;
	const path = cells ? cells.slice(1).map((i) => ({ x: cellX(o, g.cols, i), z: cellZ(o, g.cols, i) })) : [];
	return { path, goal: { x: goal.x, z: goal.z }, ttl: REPLAN_STEPS };
}

/**
 * One chasing step from `from` towards `to` (the brain's straight step), kept
 * out of boxes, heading for `goal` (the heir). When boxes block the way, it
 * plans a path over a coarse grid of the room and follows it, cutting to the
 * farthest waypoint it can walk to straight. So a chaser gets round long
 * blocks, blocks flush with the room edge at one end, and runs of touching
 * blocks (#139, #154). A goal no path reaches (across a gap) stops it at the block.
 */
export function stepAround(
	o: Obstacles,
	from: { x: number; z: number },
	to: { x: number; z: number },
	goal: { x: number; z: number },
	r: number,
	detour: Detour | null,
): { x: number; z: number; detour: Detour | null } {
	const step = Math.hypot(to.x - from.x, to.z - from.z);
	if (step < 1e-6) return { ...resolveCircle(o, to.x, to.z, r), detour: null };
	const p = resolveCircle(o, to.x, to.z, r);
	if (clearWalk(o, from, goal, r * WALK_SLACK)) return { ...p, detour: null };
	const drift = detour ? Math.hypot(goal.x - detour.goal.x, goal.z - detour.goal.z) : Infinity;
	if (!detour || detour.ttl <= 0 || drift > REPLAN_DRIFT) detour = plan(o, from, goal, r);
	else detour = { ...detour, ttl: detour.ttl - 1 };
	const path = detour.path;
	if (!path.length) return { ...p, detour };
	// Drop waypoints already reached, then aim at the farthest one in straight view.
	while (path.length > 1 && Math.hypot(path[0]!.x - from.x, path[0]!.z - from.z) < step) path.shift();
	let aim = path[0]!;
	for (let k = path.length - 1; k > 0; k--) {
		if (clearWalk(o, from, path[k]!, r * WALK_SLACK)) {
			aim = path[k]!;
			path.splice(0, k);
			break;
		}
	}
	const dx = aim.x - from.x;
	const dz = aim.z - from.z;
	const d = Math.hypot(dx, dz);
	const s = Math.min(step, d);
	const q = d > 1e-6 ? resolveCircle(o, from.x + (dx / d) * s, from.z + (dz / d) * s, r) : p;
	if (d <= step) path.shift();
	// Route walked: plan afresh next step if the way is still blocked.
	return { ...q, detour: path.length ? detour : null };
}

/** Whether a projectile at (x, z) has hit a wall, a pillar or the room edge. */
export function blocksShot(o: Obstacles, x: number, z: number): boolean {
	if (Math.abs(x) > o.halfWidth || Math.abs(z) > o.halfDepth) return true;
	return o.boxes.some((b) => b.solid && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
}

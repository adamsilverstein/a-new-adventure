import type { BlockDef, RoomDef, RoomStateDef } from '../world/rooms';

interface Box {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
	/** Tall enough to stop projectiles. */
	solid: boolean;
}

/** The room as enemies see it: bounds plus axis-aligned boxes they walk around. */
export interface Obstacles {
	halfWidth: number;
	halfDepth: number;
	boxes: Box[];
}

/** Blocks enemies won't walk into. Gaps too: enemies can't dash, so they stay out of holes. */
const WALK_BLOCKERS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'tree', 'platform', 'rubble', 'gap']);
const SHOT_BLOCKERS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'tree']);

export function buildObstacles(room: Pick<RoomDef, 'size'>, state: Pick<RoomStateDef, 'blocks'>): Obstacles {
	return {
		halfWidth: room.size.width / 2,
		halfDepth: room.size.depth / 2,
		boxes: state.blocks
			.filter((b) => WALK_BLOCKERS.has(b.kind))
			.map((b) => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2, solid: SHOT_BLOCKERS.has(b.kind) })),
	};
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

/** A walk round one box, kept between steps so a chaser commits to a side. */
export interface Detour {
	box: number;
	/** Slides along z (pressed against an x face) or along x. */
	alongZ: boolean;
	dir: 1 | -1;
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

/**
 * One chasing step from `from` towards `to` (the brain's straight step), kept
 * out of boxes, heading for `goal` (the heir). When a box cancels most of the
 * step, it starts a detour: slide along the face it hit towards that face's
 * nearer end (not an end flush with the room edge), then round the end, until
 * the way to the goal is clear of that box. Enemies have no pathfinding, so
 * this walks them round a long trunk instead of stopping dead behind it (#139).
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
	if (detour && crosses(o, detour.box, from, goal, r * 0.9)) {
		const b = o.boxes[detour.box]!;
		const [lo, hi, at] = detour.alongZ ? [b.minZ, b.maxZ, from.z] : [b.minX, b.maxX, from.x];
		// Still beside the face: slide along it. Past its end: go round, towards the goal's side.
		const beside = at > lo - r && at < hi + r;
		let x = from.x;
		let z = from.z;
		if (detour.alongZ) {
			if (beside) z += detour.dir * step;
			else x += (Math.sign(goal.x - from.x) || 1) * step;
		} else if (beside) x += detour.dir * step;
		else z += (Math.sign(goal.z - from.z) || 1) * step;
		return { ...resolveCircle(o, x, z, r), detour };
	}
	const p = resolveCircle(o, to.x, to.z, r);
	// Enough progress along the intended step: nothing to walk round.
	const progress = ((p.x - from.x) * (to.x - from.x) + (p.z - from.z) * (to.z - from.z)) / step;
	if (progress > step * 0.5) return { ...p, detour: null };
	for (let i = 0; i < o.boxes.length; i++) {
		const b = o.boxes[i]!;
		const cx = Math.min(Math.max(p.x, b.minX), b.maxX);
		const cz = Math.min(Math.max(p.z, b.minZ), b.maxZ);
		if (Math.hypot(p.x - cx, p.z - cz) > r + 0.05) continue;
		const alongZ = Math.abs(p.x - cx) > Math.abs(p.z - cz);
		const [lo, hi, at, edge] = alongZ ? [b.minZ, b.maxZ, p.z, o.halfDepth] : [b.minX, b.maxX, p.x, o.halfWidth];
		const loOpen = lo - 2 * r > -edge;
		const hiOpen = hi + 2 * r < edge;
		const dir: 1 | -1 = loOpen && (!hiOpen || at - lo < hi - at) ? -1 : 1;
		const next: Detour = { box: i, alongZ, dir };
		const q = resolveCircle(o, alongZ ? p.x : p.x + dir * step, alongZ ? p.z + dir * step : p.z, r);
		return { ...q, detour: next };
	}
	return { ...p, detour: null };
}

/** Whether a projectile at (x, z) has hit a wall, a pillar or the room edge. */
export function blocksShot(o: Obstacles, x: number, z: number): boolean {
	if (Math.abs(x) > o.halfWidth || Math.abs(z) > o.halfDepth) return true;
	return o.boxes.some((b) => b.solid && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
}

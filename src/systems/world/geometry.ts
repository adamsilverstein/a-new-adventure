import type { Vec3 } from '@core/types';
import type { DoorDef, RoomDef, WallSide } from './rooms';

/** Axis-aligned rectangle on the floor, centre-based like `BlockDef`. */
export interface Rect {
	x: number;
	z: number;
	w: number;
	d: number;
}

/** Boundary wall thickness. */
export const WALL_THICKNESS = 0.5;
/** Wall heights: tall at the back, low towards the camera so the heir is never hidden. */
export const WALL_HEIGHT: Record<WallSide, number> = { north: 3, east: 3, west: 3, south: 0.6 };
/** How far inside a door the heir arrives. */
export const ARRIVAL_INSET = 1.5;
/**
 * The heir crosses a door once its centre is this close to the wall line, inside the opening.
 * Deep enough that the whole lit threshold (exit-markers.ts) fires, short of the arrival point (#208).
 */
export const DOOR_TRIGGER_DEPTH = 1;
/** Past each side of the opening, so a heir half on the lit floor, pressed to the jamb, still goes through. */
export const DOOR_TRIGGER_SLACK = 0.2;

export const doorWidth = (door: DoorDef): number => door.width ?? 2;

const isNorthSouth = (side: WallSide): boolean => side === 'north' || side === 'south';

/** Centre of a door on its wall line, room-local. */
export function doorPosition(def: RoomDef, door: DoorDef): Vec3 {
	const hw = def.size.width / 2;
	const hd = def.size.depth / 2;
	switch (door.side) {
		case 'north':
			return { x: door.offset, y: 0, z: -hd };
		case 'south':
			return { x: door.offset, y: 0, z: hd };
		case 'east':
			return { x: hw, y: 0, z: door.offset };
		case 'west':
			return { x: -hw, y: 0, z: door.offset };
	}
}

/** Unit vector from the door into the room. */
export function inward(side: WallSide): { x: number; z: number } {
	return { north: { x: 0, z: 1 }, south: { x: 0, z: -1 }, east: { x: -1, z: 0 }, west: { x: 1, z: 0 } }[side];
}

/** How far a door's floor runs out past the wall line: through the wall and a step beyond, so the opening never leads into the void. */
export const SILL_DEPTH = WALL_THICKNESS + 0.6;

/** The floor under a door's opening, outside the room's own rectangle. */
export function sillRect(def: RoomDef, door: DoorDef): Rect {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	const w = doorWidth(door);
	const along = isNorthSouth(door.side);
	return { x: p.x - (n.x * SILL_DEPTH) / 2, z: p.z - (n.z * SILL_DEPTH) / 2, w: along ? w : SILL_DEPTH, d: along ? SILL_DEPTH : w };
}

/** Point just inside a door, where the heir arrives. */
export function arrivalPoint(def: RoomDef, door: DoorDef): Vec3 {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	return { x: p.x + n.x * ARRIVAL_INSET, y: 0, z: p.z + n.z * ARRIVAL_INSET };
}

/**
 * A door the heir just came through re-arms once they are this far in (well past the arrival
 * point) or this far to the side of its opening, or head back into it (world/index.ts), so a
 * knockback towards it from the arrival point doesn't throw them straight out again.
 */
export const DOOR_REARM = { depth: 2.2, side: 0.6 } as const;

/** Whether the heir at `pos` is clear of a door they arrived through, so it can take them back out. */
export function clearOfArrival(def: RoomDef, door: DoorDef, pos: { x: number; z: number }): boolean {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	const depth = (pos.x - p.x) * n.x + (pos.z - p.z) * n.z;
	const along = isNorthSouth(door.side) ? pos.x - p.x : pos.z - p.z;
	return depth > DOOR_REARM.depth || Math.abs(along) > doorWidth(door) / 2 + DOOR_REARM.side;
}

/** True when `pos` is inside the door opening (give or take DOOR_TRIGGER_SLACK) and at (or past) the trigger depth. */
export function inDoorway(def: RoomDef, door: DoorDef, pos: { x: number; z: number }): boolean {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	const depth = (pos.x - p.x) * n.x + (pos.z - p.z) * n.z;
	const along = isNorthSouth(door.side) ? pos.x - p.x : pos.z - p.z;
	return depth < DOOR_TRIGGER_DEPTH && depth > -2 && Math.abs(along) < doorWidth(door) / 2 + DOOR_TRIGGER_SLACK;
}

/** How far short of a door's trigger a thrown heir stops, so the last of the throw doesn't creep into it. */
const THROW_STOP = 0.1;

/**
 * Where a step ends for an heir a blow is carrying: outside the door's trigger, whether they come
 * from in front or along the wall. One who already stands in it goes no further out.
 */
export function stopAtDoor(def: RoomDef, door: DoorDef, from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number } {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	const across = isNorthSouth(door.side);
	const local = (v: { x: number; z: number }) => ({ depth: (v.x - p.x) * n.x + (v.z - p.z) * n.z, along: across ? v.x - p.x : v.z - p.z });
	const deep = DOOR_TRIGGER_DEPTH + THROW_STOP;
	const wide = doorWidth(door) / 2 + DOOR_TRIGGER_SLACK + THROW_STOP;
	const a = local(from);
	const b = local(to);
	if (b.depth >= deep || Math.abs(b.along) >= wide) return to;
	let { depth, along } = b;
	// All the way back to `deep` and `wide`, or each new throw would creep a little nearer.
	if (inDoorway(def, door, from)) depth = Math.max(depth, a.depth);
	else if (a.depth >= DOOR_TRIGGER_DEPTH) depth = deep;
	else along = Math.sign(a.along) * wide;
	return across ? { x: p.x + along, z: p.z + depth * n.z } : { x: p.x + depth * n.x, z: p.z + along };
}

/** True when `pos` is within `reach` of a door's opening, from inside the room and in line with it: a swing there hits the door, not the wall beside it. */
export function nearDoorway(def: RoomDef, door: DoorDef, pos: { x: number; z: number }, reach: number): boolean {
	const p = doorPosition(def, door);
	const n = inward(door.side);
	const depth = (pos.x - p.x) * n.x + (pos.z - p.z) * n.z;
	const along = isNorthSouth(door.side) ? pos.x - p.x : pos.z - p.z;
	return depth < reach && depth > -2 && Math.abs(along) < doorWidth(door) / 2;
}

/** Solid spans of one boundary wall, as [from, to] along the wall, with door openings cut out. */
export function wallSpans(def: RoomDef, side: WallSide): [number, number][] {
	const half = (isNorthSouth(side) ? def.size.width : def.size.depth) / 2 + WALL_THICKNESS;
	const holes = def.doors
		.filter((d) => d.side === side)
		.map((d) => [d.offset - doorWidth(d) / 2, d.offset + doorWidth(d) / 2] as [number, number])
		.sort((a, b) => a[0] - b[0]);
	const spans: [number, number][] = [];
	let at = -half;
	for (const [from, to] of holes) {
		if (from > at) spans.push([at, from]);
		at = Math.max(at, to);
	}
	if (at < half) spans.push([at, half]);
	return spans;
}

/** Rect of a wall span on `side`, in room coordinates. */
export function spanRect(def: RoomDef, side: WallSide, [from, to]: [number, number]): Rect {
	const hw = def.size.width / 2;
	const hd = def.size.depth / 2;
	const t = WALL_THICKNESS;
	const mid = (from + to) / 2;
	const len = to - from;
	switch (side) {
		case 'north':
			return { x: mid, z: -hd - t / 2, w: len, d: t };
		case 'south':
			return { x: mid, z: hd + t / 2, w: len, d: t };
		case 'east':
			return { x: hw + t / 2, z: mid, w: t, d: len };
		case 'west':
			return { x: -hw - t / 2, z: mid, w: t, d: len };
	}
}

/** How far short of the south wall's outer face an east or west wall's piece stops, metres. */
export const WALL_CORNER_INSET = 0.02;

/**
 * The rect a wall span's piece is drawn in. The spans meet at the corners, so an east or west wall's
 * south end would lie on the plane of the south wall's outer face, which faces the camera, and the two
 * flicker (#442). Those pieces stop just short of it, inside the south wall. The collider keeps `spanRect`.
 */
export function wallPieceRect(def: RoomDef, side: WallSide, span: [number, number]): Rect {
	const r = spanRect(def, side, span);
	const southEnd = def.size.depth / 2 + WALL_THICKNESS;
	if (isNorthSouth(side) || span[1] < southEnd) return r;
	return { ...r, z: r.z - WALL_CORNER_INSET / 2, d: r.d - WALL_CORNER_INSET };
}

const edges = (r: Rect) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 });

/**
 * Tile `area` with rectangles that avoid every hole, so the floor collider
 * has real gaps. Cells on a grid of hole edges, merged along x per row.
 */
export function subtractRects(area: Rect, holes: Rect[]): Rect[] {
	const a = edges(area);
	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	const xs = new Set([a.x0, a.x1]);
	const zs = new Set([a.z0, a.z1]);
	for (const h of holes.map(edges)) {
		xs.add(clamp(h.x0, a.x0, a.x1)).add(clamp(h.x1, a.x0, a.x1));
		zs.add(clamp(h.z0, a.z0, a.z1)).add(clamp(h.z1, a.z0, a.z1));
	}
	const xCuts = [...xs].sort((p, q) => p - q);
	const zCuts = [...zs].sort((p, q) => p - q);
	const inHole = (x: number, z: number) => holes.some((h) => inRect({ x, z }, h));
	const out: Rect[] = [];
	for (let j = 0; j < zCuts.length - 1; j++) {
		const z0 = zCuts[j]!;
		const z1 = zCuts[j + 1]!;
		if (z1 - z0 < 1e-6) continue;
		let runStart: number | null = null;
		for (let i = 0; i < xCuts.length; i++) {
			const x0 = xCuts[i]!;
			const x1 = xCuts[i + 1];
			const solid = x1 !== undefined && x1 - x0 > 1e-6 && !inHole((x0 + x1) / 2, (z0 + z1) / 2);
			if (solid && runStart === null) runStart = x0;
			if (!solid && runStart !== null) {
				out.push({ x: (runStart + x0) / 2, z: (z0 + z1) / 2, w: x0 - runStart, d: z1 - z0 });
				runStart = null;
			}
		}
	}
	return out;
}

/** Point in rect, with the rect shrunk by `margin` on every side (negative grows it). */
export function inRect(p: { x: number; z: number }, r: Rect, margin = 0): boolean {
	return Math.abs(p.x - r.x) < r.w / 2 - margin && Math.abs(p.z - r.z) < r.d / 2 - margin;
}

/** Quaternion for a rotation about Y, in Rapier's shape. */
export function yRotation(radians: number): { x: number; y: number; z: number; w: number } {
	return { x: 0, y: Math.sin(radians / 2), z: 0, w: Math.cos(radians / 2) };
}

/**
 * The point on a segment through `centre`, `halfLength` each way along `yaw`
 * (0 = along +x), nearest to `p`. A long breakable reports this as its
 * position, so combat's circle test becomes a capsule along its length.
 */
export function nearestOnSegment(p: { x: number; z: number }, centre: { x: number; z: number }, halfLength: number, yaw: number): { x: number; z: number } {
	const ax = Math.cos(yaw);
	const az = -Math.sin(yaw);
	const t = Math.max(-halfLength, Math.min(halfLength, (p.x - centre.x) * ax + (p.z - centre.z) * az));
	return { x: centre.x + ax * t, z: centre.z + az * t };
}

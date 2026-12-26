import type { BlockDef, PropDef, PropKind, RoomStateDef } from './types';

/** Half-sizes (x, z) of props before rotation, as build.ts gives them colliders. A prop not listed is a metre across. */
const HALF: Partial<Record<PropKind, readonly [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	bramble: [0.45, 0.45],
	'cracked-wall': [1.5, 0.3],
	'rotten-log': [1.5, 0.35],
	chest: [0.6, 0.4],
	'hidden-chest': [0.6, 0.4],
};

interface Point {
	x: number;
	z: number;
}

/** `p` in the prop's own axes, where its footprint is a plain rectangle. */
function local(prop: PropDef, p: Point): Point {
	const a = prop.rotation ?? 0;
	const dx = p.x - prop.x;
	const dz = p.z - prop.z;
	return { x: dx * Math.cos(a) - dz * Math.sin(a), z: dx * Math.sin(a) + dz * Math.cos(a) };
}

/** Metres from a point to the prop's footprint, rotation included. 0 inside it. */
export function propGap(prop: PropDef, p: Point): number {
	const [hx, hz] = HALF[prop.kind] ?? [0.5, 0.5];
	const q = local(prop, p);
	return Math.hypot(Math.max(0, Math.abs(q.x) - hx), Math.max(0, Math.abs(q.z) - hz));
}

/** Whether the line from `a` to `b` crosses a rectangle of these half-sizes round the origin. */
function crosses(a: Point, b: Point, hx: number, hz: number): boolean {
	let from = 0;
	let to = 1;
	for (const [start, d, h] of [
		[a.x, b.x - a.x, hx],
		[a.z, b.z - a.z, hz],
	] as const) {
		if (Math.abs(d) < 1e-9) {
			if (Math.abs(start) > h) return false;
			continue;
		}
		const t1 = (-h - start) / d;
		const t2 = (h - start) / d;
		from = Math.max(from, Math.min(t1, t2));
		to = Math.min(to, Math.max(t1, t2));
	}
	return from <= to;
}

const HIDING_BLOCKS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'tree']);
/** Too low or too narrow to hide an enemy across a room. */
const LOW_PROPS: ReadonlySet<PropKind> = new Set(['pot', 'bramble', 'barrel']);

/** Whether something in the room stands between a point, such as where the heir walks in, and a spot. */
export function hiddenFrom(state: Pick<RoomStateDef, 'blocks' | 'props'>, from: Point, spot: Point): boolean {
	return (
		state.blocks.some((b) => HIDING_BLOCKS.has(b.kind) && crosses({ x: from.x - b.x, z: from.z - b.z }, { x: spot.x - b.x, z: spot.z - b.z }, b.w / 2, b.d / 2)) ||
		state.props.some((p) => {
			const half = HALF[p.kind];
			return half !== undefined && !LOW_PROPS.has(p.kind) && crosses(local(p, from), local(p, spot), half[0], half[1]);
		})
	);
}

/** Whether a prop stands just in front of a spot as the camera sees it, from the south and above, and hides an enemy there. */
export function behindProp(state: Pick<RoomStateDef, 'props'>, spot: Point): boolean {
	return state.props.some((p) => p.kind !== 'pot' && p.kind !== 'bramble' && propGap(p, { x: spot.x, z: spot.z + 1 }) < 0.4);
}

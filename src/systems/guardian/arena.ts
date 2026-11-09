import type { BlockDef, PropDef, RoomDef, RoomStateDef } from '../world/rooms';

interface Box {
	/** The prop id, for props a heir can smash out of the way. */
	propId?: string;
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
}

/** A spawn's fight floor, room-local: centre and size (see `SpawnDef.arena`). */
export interface Rect {
	x: number;
	z: number;
	w: number;
	d: number;
}

/** The glade as the guardian sees it: room bounds plus the boxes it can't walk through. */
export interface Arena {
	halfWidth: number;
	halfDepth: number;
	boxes: Box[];
	/** Planks it can walk on, by block id. A broken one becomes a box (a gap). */
	planks: (Box & { id: string })[];
	/** Keeps it on its fight floor (the troll's deck) instead of the whole room. */
	bounds?: Rect;
}

/** Everything that stops a charge. Water and gaps too: the stag won't run into either. */
const BLOCKERS: ReadonlySet<BlockDef['kind']> = new Set(['wall', 'pillar', 'platform', 'rubble', 'gap', 'water', 'tree']);
/** Props big enough to stop a charge, with their half size. Brambles close gaps in a tree ring, so they count. Pots don't. */
const PROP_BLOCKERS: Partial<Record<PropDef['kind'], number>> = {
	bramble: 0.6,
	'rotten-log': 0.7,
	crate: 0.45,
	barrel: 0.45,
	shrine: 0.8,
	'stash-chest': 0.6,
	'seal-stone': 0.6,
};

export function buildArena(room: Pick<RoomDef, 'size'>, state: Pick<RoomStateDef, 'blocks'> & Partial<Pick<RoomStateDef, 'props'>> | undefined, smashed: ReadonlySet<string> = new Set()): Arena {
	const blocks = (state?.blocks ?? [])
		.filter((b) => BLOCKERS.has(b.kind))
		.map((b) => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 }));
	const props = (state?.props ?? []).flatMap((p) => {
		const half = PROP_BLOCKERS[p.kind];
		if (half === undefined || smashed.has(p.id)) return [];
		return [{ propId: p.id, minX: p.x - half, maxX: p.x + half, minZ: p.z - half, maxZ: p.z + half }];
	});
	const planks = (state?.blocks ?? []).flatMap((b) => (b.kind === 'plank' && b.id ? [{ id: b.id, minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 }] : []));
	return { halfWidth: room.size.width / 2, halfDepth: room.size.depth / 2, boxes: [...blocks, ...props], planks };
}

/** Whether a point is on the rect, with `margin` metres of slack. */
export function inRect(r: Rect, x: number, z: number, margin = 0): boolean {
	return Math.abs(x - r.x) <= r.w / 2 + margin && Math.abs(z - r.z) <= r.d / 2 + margin;
}

/** Plank ids within `radius` of a point: the ones a slam there breaks. */
export function planksNear(a: Arena, x: number, z: number, radius: number): string[] {
	return a.planks
		.filter((p) => {
			const cx = Math.min(Math.max(x, p.minX), p.maxX);
			const cz = Math.min(Math.max(z, p.minZ), p.maxZ);
			return Math.hypot(x - cx, z - cz) <= radius;
		})
		.map((p) => p.id);
}

/** world/ broke a plank: it is a gap now, which stops the guardian like any other. */
export function breakPlank(a: Arena, id: string): void {
	const plank = a.planks.find((p) => p.id === id);
	if (!plank) return;
	a.planks = a.planks.filter((p) => p !== plank);
	a.boxes.push({ minX: plank.minX, maxX: plank.maxX, minZ: plank.minZ, maxZ: plank.maxZ });
}

/** A prop was smashed: it no longer stops anything. */
export function clearProp(a: Arena, propId: string): void {
	a.boxes = a.boxes.filter((b) => b.propId !== propId);
}

/**
 * Push a circle out of every box and back inside the room (with a margin for
 * the walls). `blocked` says whether anything moved it, which ends a charge.
 */
export function collide(a: Arena, x: number, z: number, r: number): { x: number; z: number; blocked: boolean } {
	const x0 = x;
	const z0 = z;
	for (const b of a.boxes) {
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
			const exits = [x - b.minX + r, b.maxX - x + r, z - b.minZ + r, b.maxZ - z + r];
			const i = exits.indexOf(Math.min(...exits));
			if (i === 0) x = b.minX - r;
			else if (i === 1) x = b.maxX + r;
			else if (i === 2) z = b.minZ - r;
			else z = b.maxZ + r;
		}
	}
	const wall = 0.5;
	x = Math.min(Math.max(x, -a.halfWidth + r + wall), a.halfWidth - r - wall);
	z = Math.min(Math.max(z, -a.halfDepth + r + wall), a.halfDepth - r - wall);
	if (a.bounds) {
		// The rails: the deck is narrow, so keep the centre on it rather than the whole body.
		const { x: bx, z: bz, w, d } = a.bounds;
		const hx = Math.max(0, w / 2 - r * 0.5);
		const hz = Math.max(0, d / 2 - r * 0.5);
		x = Math.min(Math.max(x, bx - hx), bx + hx);
		z = Math.min(Math.max(z, bz - hz), bz + hz);
	}
	return { x, z, blocked: Math.hypot(x - x0, z - z0) > 1e-4 };
}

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

/** Whether a projectile at (x, z) has hit a wall, a pillar or the room edge. */
export function blocksShot(o: Obstacles, x: number, z: number): boolean {
	if (Math.abs(x) > o.halfWidth || Math.abs(z) > o.halfDepth) return true;
	return o.boxes.some((b) => b.solid && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
}

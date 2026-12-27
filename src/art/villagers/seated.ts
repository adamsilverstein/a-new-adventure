import type { BufferAttribute, BufferGeometry } from 'three';

/** How far the legs come up, radians: just short of level, so the heels rest on the ground. */
const FOLD = 1.42;
/** How far they slump back, radians. */
const SLUMP = 0.3;
/** Length of the body the fold is spread over, metres. */
const OVER = 0.36;

/**
 * A villager sat on the ground with their legs out in front: a copy of a standing model, folded at `hip` (metres up).
 * Skirts and hands in the lap fold with the legs. Feet still towards +z, the seat at the origin on y = 0.
 */
export function seated(standing: BufferGeometry, hip: number): BufferGeometry {
	const g = standing.clone();
	g.name = `${standing.name}:seated`;
	const pos = g.getAttribute('position') as BufferAttribute;
	const radius = OVER / FOLD;
	let low = Infinity;
	for (let i = 0; i < pos.count; i++) {
		const down = hip - pos.getY(i);
		if (down > 0) {
			const angle = Math.min(1, down / OVER) * FOLD;
			const past = Math.max(0, down - OVER);
			const front = pos.getZ(i);
			pos.setY(i, hip - radius * Math.sin(angle) - past * Math.cos(FOLD) + front * Math.sin(angle));
			pos.setZ(i, radius * (1 - Math.cos(angle)) + past * Math.sin(FOLD) + front * Math.cos(angle));
		} else {
			// Eased in over a hand's width, so the waist bends and doesn't break.
			const lean = SLUMP * Math.min(1, -down / 0.12);
			const front = pos.getZ(i);
			pos.setY(i, hip - down * Math.cos(lean) + front * Math.sin(lean));
			pos.setZ(i, down * Math.sin(lean) + front * Math.cos(lean));
		}
		low = Math.min(low, pos.getY(i));
	}
	g.translate(0, -low, 0);
	g.computeVertexNormals();
	g.computeBoundingBox();
	g.computeBoundingSphere();
	return g;
}

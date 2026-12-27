import { type BufferGeometry, Mesh, type Material, type Object3D, SphereGeometry } from 'three';
import { Parts } from '@art/kit/parts';

type V3 = readonly [number, number, number];

/** A pair of eyelids for one kind of head, in its joint's frame: `at` is the left eye's middle, `size` half its extent. */
export interface LidShape {
	at: V3;
	size: V3;
	color: number;
	top: number;
}

/** Both lids in one mesh, hung from the top of the eyes, so its height alone draws them down. */
export function lidGeometry({ at: [x, , z], size: [w, h, d], color, top }: LidShape): BufferGeometry {
	const parts = new Parts(1);
	for (const s of [-1, 1]) parts.add(new SphereGeometry(1, 8, 6), { color, top, tint: 0.03, at: [s * x, -h, z], scale: [w, h, d] });
	return parts.build('guardian:lids').geometry;
}

/** Puts lids on a head, open. `shut` 0..1 draws them down. The geometry stays the caller's. */
export function createLids(head: Object3D, geometry: BufferGeometry, { at, size }: LidShape, material: Material): { shut(k: number): void } {
	const lids = new Mesh(geometry, material);
	lids.name = 'guardian:lids';
	lids.position.y = at[1] + size[1];
	lids.visible = false;
	head.add(lids);
	return {
		shut(k) {
			lids.visible = k > 0;
			lids.scale.y = Math.max(0.001, k);
		},
	};
}

import { BufferGeometry, ConeGeometry, Float32BufferAttribute } from 'three';
import { type PartOptions, shape } from '../kit/parts';
import type { Point } from './shapes';

/** One cross-section of a loft: its centre, half width, and how far it reaches above and below the centre. */
export type Section = [z: number, y: number, halfWidth: number, up: number, down: number];

/**
 * A closed skin drawn over cross-sections along +z, front to back or back to front: bodies, necks
 * and heads, where the swell of rib and haunch is the shape. Stand it up with `rotateX(-PI / 2)`.
 */
export function loft(sections: Section[], sides = 10): BufferGeometry {
	const pos: number[] = [];
	const index: number[] = [];
	for (const [z, y, w, up, down] of sections) {
		for (let i = 0; i < sides; i++) {
			const a = (i / sides) * Math.PI * 2;
			const s = Math.sin(a);
			pos.push(Math.cos(a) * w, y + s * (s > 0 ? up : down), z);
		}
	}
	const forward = sections.at(-1)![0] > sections[0]![0];
	const tri = (a: number, b: number, c: number) => void (forward ? index.push(a, b, c) : index.push(a, c, b));
	for (let r = 0; r < sections.length - 1; r++) {
		for (let i = 0; i < sides; i++) {
			const j = (i + 1) % sides;
			const a = r * sides;
			const b = a + sides;
			tri(a + i, a + j, b + j);
			tri(a + i, b + j, b + i);
		}
	}
	const last = (sections.length - 1) * sides;
	for (let i = 1; i < sides - 1; i++) {
		tri(0, i + 1, i);
		tri(last, last + i, last + i + 1);
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geo.setIndex(index);
	return geo;
}

/**
 * A four-sided spike from `at` along `dir`: tufts of fur, blades, thorns and leaves. `color` is its
 * root and `tip` its point; `flat` thins it, like a leaf. Its open root is meant to sit in the body.
 */
export function spike(at: Point, dir: Point, length: number, width: number, color: number, tip: number, flat = 1): [BufferGeometry, PartOptions] {
	const cone = shape('creature:spike', () => new ConeGeometry(1, 1, 4, 1, true).translate(0, 0.5, 0));
	const l = Math.hypot(...dir);
	return [cone, { color, top: tip, at, rot: [Math.acos(dir[1] / l), Math.atan2(dir[0], dir[2]), 0], scale: [width, length, width * flat] }];
}

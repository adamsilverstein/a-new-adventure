import { Color, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { riverKit } from './index';

const mesh = (o: Object3D): Mesh => {
	let found: Mesh | undefined;
	o.traverse((c) => (found ??= c instanceof Mesh ? c : undefined));
	return found!;
};

const PETALS = [0xf0d050, 0xe87a8a, 0xf4f0e0, 0x9a8ae0].map((hex) => new Color(hex));

/** How far up each petal faces, at the rails where the flower boxes hang. */
function petals(o: Object3D): number[] {
	const [p, n, c] = ['position', 'normal', 'color'].map((k) => mesh(o).geometry.getAttribute(k)!);
	const up: number[] = [];
	for (let i = 0; i < p!.count; i += 3) {
		if (p!.getY(i) < 0.88) continue;
		// Each face is shaded a little, so compare hue by the channels' ratios.
		const [r, g, b] = [c!.getX(i), c!.getY(i), c!.getZ(i)];
		if (PETALS.some((q) => Math.abs(g / r - q.g / q.r) < 0.01 && Math.abs(b / r - q.b / q.r) < 0.01)) up.push(n!.getY(i));
	}
	return up;
}

describe('bridge flowers', () => {
	it('face up on the mended bridge, and grow on no other', () => {
		const found = petals(riverKit.bridge({ seed: 4, condition: 'mended' }));
		expect(found.length).toBeGreaterThanOrEqual(40);
		expect(Math.min(...found)).toBeGreaterThan(0.3);
		for (const condition of ['broken', 'fallen'] as const) expect(petals(riverKit.bridge({ seed: 4, condition }))).toEqual([]);
	});
});

describe('cairn', () => {
	it('stays under the 0.75 m the camera cutaway starts at, so it needs no flag', () => {
		for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
			const { geometry } = mesh(riverKit.cairn({ seed }));
			geometry.computeBoundingSphere();
			expect(geometry.boundingSphere!.radius, `seed ${seed}`).toBeLessThan(0.75);
		}
	});
});

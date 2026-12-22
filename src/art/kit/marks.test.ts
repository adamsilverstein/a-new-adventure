import { Box3, type BufferAttribute, type BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { crackShape, pathStone, runeShape, scorchMark, siltBanks, torchFlame, vines } from './index';

const box = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute('position') as BufferAttribute);
const normals = (g: BufferGeometry) => {
	const n = g.getAttribute('normal');
	return Array.from({ length: n.count / 3 }, (_, i) => new Vector3().fromBufferAttribute(n, i * 3));
};
const LINE = [[0, 0], [0.1, 0.4], [-0.1, 0.8], [0, 1.2]] as const;

describe('marks', () => {
	it('runs a crack the length it is given, no wider than its splinters reach, facing both ways', () => {
		const g = crackShape(LINE, 0.1, 0.04);
		const b = box(g);
		expect(b.min.y).toBeCloseTo(0, 1);
		expect(b.max.y).toBeCloseTo(1.2, 1);
		expect(b.min.z).toBeCloseTo(-0.02);
		expect(b.max.z).toBeCloseTo(0.02);
		expect(Math.max(b.max.x, -b.min.x)).toBeLessThan(0.1 + 0.3);
		// Its front faces +z and its back -z, wherever they lie.
		const p = g.getAttribute('position');
		normals(g).forEach((n, i) => {
			const zs = [0, 1, 2].map((k) => p.getZ(i * 3 + k));
			if (zs.every((z) => z > 0)) expect(n.z).toBeCloseTo(1);
			if (zs.every((z) => z < 0)) expect(n.z).toBeCloseTo(-1);
		});
		expect(Array.from(p.array)).toEqual(Array.from(crackShape(LINE, 0.1, 0.04).getAttribute('position').array));
	});

	it('carves every face of a rune towards the heir', () => {
		const g = runeShape(0.26, 0.05, 0.42);
		for (const n of normals(g)) expect(n.z).toBeGreaterThan(0);
		// It sits where the plain ring did, notches aside.
		expect(box(g).max.x).toBeLessThan(0.26 + 0.08);
	});
});

describe('thresholds', () => {
	it('lays silt, scorch and path stones face up, low enough to walk over', () => {
		const silt = siltBanks([[0, 0, 0.9, 0.5], [0.4, 0.3, 0.8, 0.45]], 0.075);
		const scorch = scorchMark(1.4);
		for (const g of [silt, scorch]) for (const n of normals(g)) expect(n.y).toBeGreaterThan(0);
		expect(box(silt).max.y).toBeLessThan(0.1);
		expect(box(scorch).max.x).toBeLessThan(1.4 * 1.3);
		for (const seed of [1, 2, 3, 4]) {
			const stone = box(pathStone(0.3, seed));
			expect(stone.max.y).toBeLessThan(0.04);
			// Above the light on the sill, which lies at 3 cm.
			expect(stone.max.y).toBeGreaterThan(0.03);
			expect(stone.max.x).toBeLessThanOrEqual(0.3);
		}
	});

	it('draws the flame and vines in greys, so their material alone picks the colour', () => {
		for (const g of [torchFlame(), vines([-0.7, 0.6], 2.4, 0.2)]) {
			const c = g.getAttribute('color');
			for (let i = 0; i < c.count; i++) {
				expect(c.getY(i)).toBeCloseTo(c.getX(i), 5);
				expect(c.getZ(i)).toBeCloseTo(c.getX(i), 5);
			}
		}
		expect(torchFlame()).toBe(torchFlame());
		expect(torchFlame().userData.shared).toBe(true);
	});
});

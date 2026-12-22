import { Box3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { DEER, type DeerModel, fawnModel, type Limb, stagModel } from './index';
import { loft } from './loft';

const box = (g: BufferGeometry): Box3 => new Box3().setFromBufferAttribute(g.getAttribute('position') as never);
const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const limbs = (m: DeerModel): Limb[] => [m.torso, m.neck, m.head, m.glow, ...m.legs.flatMap((l) => [l.upper, l.lower])];
const FORMS = { stag: { make: stagModel, most: 7500 }, fawn: { make: fawnModel, most: 4800 } };

describe('the stag and its fawn', () => {
	it.each(Object.entries(FORMS))('%s stays within its budget, outlines included', (_name, { make, most }) => {
		const total = limbs(make()).reduce((n, l) => n + tris(l.body) + tris(l.outline), 0);
		expect(total).toBeGreaterThan(2000);
		expect(total).toBeLessThan(most);
	});

	it.each(Object.entries(FORMS))('%s is the same every time and has no broken vertices', (_name, { make }) => {
		const again = limbs(make());
		limbs(make()).forEach((limb, i) => {
			const a = Array.from(limb.body.getAttribute('position').array);
			expect(a.every(Number.isFinite)).toBe(true);
			expect(a).toEqual(Array.from(again[i]!.body.getAttribute('position').array));
			expect(Array.from(limb.outline.getAttribute('position').array).every(Number.isFinite)).toBe(true);
		});
	});

	it.each(Object.entries(FORMS))('%s stands with every hoof on the ground', (_name, { make }) => {
		make().legs.forEach((leg, i) => {
			const knee = i < 2 ? DEER.foreKnee : DEER.hock;
			const sole = DEER.torso + DEER.hips[i]![1] + knee[1] + box(leg.lower.body).min.y;
			expect(Math.abs(sole)).toBeLessThan(0.03);
		});
	});

	it('crowns the stag with antlers wider than its body, and the fawn with nubs', () => {
		const width = (g: BufferGeometry) => box(g).max.x - box(g).min.x;
		const stag = stagModel();
		expect(width(stag.glow.body)).toBeGreaterThan(width(stag.torso.body) * 1.5);
		expect(width(fawnModel().glow.body)).toBeLessThan(0.4);
	});

	it('lofts a closed skin facing outwards, whichever way it runs', () => {
		for (const ends of [[0, 1], [1, 0]] as const) {
			const g = loft(ends.map((z) => [z, 0, 0.5, 0.5, 0.5]), 8).toNonIndexed();
			const p = g.getAttribute('position');
			let volume = 0;
			for (let i = 0; i < p.count; i += 3) {
				const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]) as [number, number, number, number, number, number, number, number, number];
				volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
			}
			expect(volume).toBeCloseTo(Math.SQRT2 * 0.5, 2);
		}
	});
});

import type { Vec2 } from '@core/types';
import { describe, expect, it } from 'vitest';
import { Lean, leanFor, type Seen } from './lean';

/** A picture ten metres wide and as tall round the middle, which moves with the lean. */
const box: Seen = (p, lean) => (Math.abs(p.x - lean.x) <= 5 && Math.abs(p.z - lean.z) <= 5 ? 2 : 0);

describe('moving the picture aside for whoever is about to land (#842)', () => {
	it('stays put while all of them are in the clear', () => {
		expect(leanFor([{ x: 0, z: 0 }, { x: 4, z: -4 }], box)).toEqual({ x: 0, z: 0 });
	});

	it('moves no further than it has to, and holds there while that does', () => {
		const lean = leanFor([{ x: 0, z: 0 }, { x: -7, z: 0 }], box);
		expect(Math.hypot(lean.x, lean.z)).toBeLessThanOrEqual(2.5);
		expect(lean.x).toBeLessThanOrEqual(-2);
		expect(leanFor([{ x: 0, z: 0 }, { x: -6.8, z: 0.4 }], box, lean)).toBe(lean);
	});

	it('shows as many as it can where all of them is too many', () => {
		const lean = leanFor([{ x: 0, z: 0 }, { x: -8, z: 0 }, { x: -7, z: 1 }, { x: 20, z: 0 }], box);
		expect([{ x: 0, z: 0 }, { x: -8, z: 0 }, { x: -7, z: 1 }].every((p) => box(p, lean) === 2)).toBe(true);
	});

	it('never loses the heir to show more of the others', () => {
		const heir = { x: 4, z: 0 };
		expect(box(heir, leanFor([heir, { x: -9, z: 0 }, { x: -9, z: 1 }, { x: -9, z: -1 }], box))).toBe(2);
	});

	it('keeps them from behind a line where it can, but shows nobody less for it', () => {
		/** A line across the foot of the picture. */
		const lined: Seen = (p, lean) => (box(p, lean) && p.z - lean.z > 3 ? 1 : box(p, lean));
		const heir = { x: 0, z: 0 };
		const foe = { x: -7, z: 4 };
		const lean = leanFor([heir, foe], lined);
		expect([heir, foe].map((p) => lined(p, lean))).toEqual([2, 2]);
		// The heir is at the top already: the foe stays behind the line rather than the heir going.
		const high = { x: 0, z: -4.8 };
		const kept = leanFor([high, foe], lined);
		expect([high, foe].map((p) => lined(p, kept))).toEqual([2, 1]);
	});

	it('goes over gently, and back when there is nothing more to watch', () => {
		const lean = new Lean();
		const clear = () => box;
		const step = (points: Vec2[] | null, seconds: number) => {
			for (let t = 0; t < seconds; t += 1 / 60) lean.follow(points, clear, 1 / 60);
			return lean.now.x;
		};
		const watch = [{ x: 0, z: 0 }, { x: -7, z: 0 }];
		expect(step(watch, 1 / 60)).toBeGreaterThan(-0.3);
		expect(step(watch, 1.5)).toBeLessThan(-1.9);
		expect(step(null, 2)).toBeCloseTo(0, 1);
	});

	it('never goes faster than 4 m a second, and stands still while a blow is on its way', () => {
		const lean = new Lean();
		const points = [{ x: 0, z: 0 }, { x: -10, z: 0 }];
		let was = 0;
		for (let i = 0; i < 40; i++) {
			const { x } = lean.follow(points, () => box, 1 / 60);
			expect(Math.abs(x - was) * 60).toBeLessThanOrEqual(4.001);
			was = x;
		}
		for (let i = 0; i < 8; i++) lean.follow(points, () => box, 1 / 60, true);
		was = lean.now.x;
		for (let i = 0; i < 30; i++) lean.follow(points, () => box, 1 / 60, true);
		expect(was).toBeLessThan(-1.5);
		expect(Math.abs(lean.now.x - was)).toBeLessThan(0.02);
	});
});

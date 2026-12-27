import { describe, expect, it } from 'vitest';
import { clampToRoom, groundHalfExtents, lensClear, lookAhead, RIG, rigOffset } from './framing';

describe('camera framing', () => {
	it('sits above and south of the target at the rig distance', () => {
		const o = rigOffset(RIG);
		expect(o.y).toBeGreaterThan(o.z);
		expect(o.z).toBeGreaterThan(0);
		expect(Math.hypot(o.y, o.z)).toBeCloseTo(RIG.distance);
	});

	it('follows freely inside a big room but stops at its edges', () => {
		const half = { x: 5, z: 4 };
		const room = { width: 30, depth: 20 };
		expect(clampToRoom({ x: 3, z: -2 }, room, half)).toEqual({ x: 3, z: -2 });
		expect(clampToRoom({ x: 100, z: -100 }, room, half)).toEqual({ x: 11, z: -7 });
	});

	it('centres a room smaller than the view', () => {
		const half = groundHalfExtents(RIG, 16 / 9);
		expect(clampToRoom({ x: 4, z: 3 }, { width: 8, depth: 6 }, half)).toEqual({ x: 0, z: 0 });
	});

	it('follows the heir far enough south to keep the south wall in frame (#208)', () => {
		const half = groundHalfExtents(RIG, 16 / 9);
		expect(half.near).toBeGreaterThan(5);
		expect(half.near).toBeLessThan(half.z);
		// The old storehouse, 14 m deep: the heir at its south exit.
		const focus = clampToRoom({ x: -4, z: 6.6 }, { width: 16, depth: 14 }, half);
		expect(focus.z + half.near).toBeGreaterThanOrEqual(7 + 1 - 1e-9);
		// North stays where it was.
		expect(clampToRoom({ x: 0, z: -100 }, { width: 16, depth: 14 }, half).z).toBeCloseTo(-Math.max(0, 8 - half.z));
	});

	it('leads along velocity, capped', () => {
		expect(lookAhead({ x: 5, z: 0 }).x).toBeCloseTo(0.6);
		expect(Math.hypot(lookAhead({ x: 100, z: 100 }).x, lookAhead({ x: 100, z: 100 }).z)).toBeCloseTo(1.2);
	});

	it('gives a heir at full stride as long to react as one at a run, on a phone too', () => {
		const { near } = groundHalfExtents(RIG, 844 / 390);
		// The follow trails the heir by a seventh of a second.
		const ahead = (speed: number, stride: number) => (near + lookAhead({ x: 0, z: speed }, stride).z - speed / 7) / speed;
		expect(ahead(8.75, 1)).toBeGreaterThan(ahead(7, 0) * 0.97);
	});
});

describe('lensClear', () => {
	it('clears the lens of a low shot, and leaves the ground at the foot of the picture', () => {
		for (const [distance, pitchDeg] of [[7.4, 12], [10.7, 9], [19, 12]] as const) {
			const height = 0.75 + distance * Math.sin((pitchDeg * Math.PI) / 180);
			const ground = (height / Math.sin(((pitchDeg + 20) * Math.PI) / 180)) * Math.cos((20 * Math.PI) / 180);
			expect(lensClear(height, pitchDeg)).toBeGreaterThan(1.5);
			expect(lensClear(height, pitchDeg)).toBeLessThan(ground);
		}
	});

	it('is nothing from above, where the heads of trees belong in the picture', () => {
		expect(lensClear(13, 52)).toBe(0);
	});
});

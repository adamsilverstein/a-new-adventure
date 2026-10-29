import { describe, expect, it } from 'vitest';
import { FALL_Y, PitTracker } from './pits';

describe('PitTracker', () => {
	const gap = { x: 0, z: 0, w: 2, d: 12 };

	it('puts a heir who walks into a gap back where they last stood safely', () => {
		const pits = new PitTracker();
		pits.reset([gap], { x: -8, z: 0 });
		expect(pits.step({ x: -4, y: 0, z: 1 }, false)).toBeNull();
		expect(pits.step({ x: -1.2, y: 0, z: 1 }, false)).toBeNull();
		expect(pits.step({ x: 0, y: 0, z: 1 }, false)).toEqual({ x: -4, z: 1 });
	});

	it('lets a dash carry the heir over', () => {
		const pits = new PitTracker();
		pits.reset([gap], { x: -8, z: 0 });
		expect(pits.step({ x: -0.5, y: 0, z: 0 }, true)).toBeNull();
		expect(pits.step({ x: 0.5, y: 0, z: 0 }, true)).toBeNull();
		expect(pits.step({ x: 2, y: 0, z: 0 }, false)).toBeNull();
		// Safe spot is now on the far side.
		expect(pits.step({ x: 0, y: 0, z: 0 }, false)).toEqual({ x: 2, z: 0 });
	});

	it('forgives clipping the edge, and catches falling through the floor', () => {
		const pits = new PitTracker();
		pits.reset([gap], { x: -8, z: 0 });
		expect(pits.step({ x: -0.8, y: 0, z: 0 }, false)).toBeNull();
		expect(pits.step({ x: 5, y: FALL_Y - 1, z: 0 }, false)).toEqual({ x: -8, z: 0 });
	});
});

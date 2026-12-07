import { describe, expect, it } from 'vitest';
import { buildArena } from './arena';
import { createFighter, keepOffHeir } from './fighter';

const open = buildArena({ size: { width: 30, depth: 26 } }, { blocks: [] });
const STEP = 1 / 60;

describe('keepOffHeir (#518)', () => {
	it('eases a body that ends a step inside the heir back to their edge over a few steps', () => {
		const b = createFighter('troll', 0, 0, 1);
		b.state = 'kneel';
		const heir = { x: 0, z: 0.5, r: 0.45 };
		const edge = 0.45 + 1.3 - 0.1;
		let steps = 0;
		for (let prev = b.z; Math.hypot(b.x, b.z - 0.5) < edge - 1e-9 && steps < 60; prev = b.z, steps++) {
			keepOffHeir(b, heir, open, STEP);
			// About 0.25 m a step, never a pop.
			expect(prev - b.z).toBeLessThanOrEqual(0.25 + 1e-9);
		}
		expect(steps).toBe(5);
		expect(Math.hypot(b.x, b.z - 0.5)).toBeCloseTo(edge, 5);
		expect(b.z).toBeLessThan(0.5);
	});

	it('clears a body dead on the heir within six steps', () => {
		const b = createFighter('old-stag', 0, 0, 1);
		for (let i = 0; i < 6; i++) keepOffHeir(b, { x: 0, z: 0, r: 0.45 }, open, STEP);
		expect(Math.hypot(b.x, b.z)).toBeCloseTo(0.45 + 1.1 - 0.1, 5);
	});

	it('leaves a heir who only walked up to it, so they cannot shove it along', () => {
		const b = createFighter('old-stag', 0, 0, 1);
		keepOffHeir(b, { x: 0, z: 0.45 + 1.1 - 0.05, r: 0.45 }, open, STEP);
		expect(b).toMatchObject({ x: 0, z: 0 });
	});

	it('lets a charge run through the heir, and leaves the fallen where they fell', () => {
		for (const state of ['charge', 'fallen'] as const) {
			const b = createFighter('old-stag', 0, 0, 1);
			b.state = state;
			keepOffHeir(b, { x: 0, z: 0.2, r: 0.45 }, open, STEP);
			expect(b).toMatchObject({ x: 0, z: 0 });
		}
	});

	it('does nothing without a heir to keep off', () => {
		const b = createFighter('troll', 0, 0, 1);
		keepOffHeir(b, null, open, STEP);
		expect(b).toMatchObject({ x: 0, z: 0 });
	});
});

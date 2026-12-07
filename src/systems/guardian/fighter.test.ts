import { describe, expect, it } from 'vitest';
import { buildArena } from './arena';
import { createFighter, keepOffHeir } from './fighter';

const open = buildArena({ size: { width: 30, depth: 26 } }, { blocks: [] });

describe('keepOffHeir (#518)', () => {
	it('puts a body that ends a step inside the heir back at their edge', () => {
		const b = createFighter('troll', 0, 0, 1);
		b.state = 'kneel';
		keepOffHeir(b, { x: 0, z: 0.5, r: 0.45 }, open);
		expect(Math.hypot(b.x, b.z - 0.5)).toBeCloseTo(0.45 + 1.3 - 0.1, 5);
		expect(b.z).toBeLessThan(0.5);
	});

	it('leaves a heir who only walked up to it, so they cannot shove it along', () => {
		const b = createFighter('old-stag', 0, 0, 1);
		keepOffHeir(b, { x: 0, z: 0.45 + 1.1 - 0.05, r: 0.45 }, open);
		expect(b).toMatchObject({ x: 0, z: 0 });
	});

	it('lets a charge run through the heir, and leaves the fallen where they fell', () => {
		for (const state of ['charge', 'fallen'] as const) {
			const b = createFighter('old-stag', 0, 0, 1);
			b.state = state;
			keepOffHeir(b, { x: 0, z: 0.2, r: 0.45 }, open);
			expect(b).toMatchObject({ x: 0, z: 0 });
		}
	});

	it('does nothing without a heir to keep off', () => {
		const b = createFighter('troll', 0, 0, 1);
		keepOffHeir(b, null, open);
		expect(b).toMatchObject({ x: 0, z: 0 });
	});
});

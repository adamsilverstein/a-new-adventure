import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { addSwell } from './through';

describe('addSwell', () => {
	it('swells every face at a corner the same way, so the outline has no cracks', () => {
		const box = new BoxGeometry(1, 1, 1);
		addSwell(box);
		const { position, swellBy } = box.attributes;
		for (let i = 0; i < position!.count; i++) {
			const [x, y, z] = [swellBy!.getX(i), swellBy!.getY(i), swellBy!.getZ(i)];
			expect(Math.hypot(x, y, z)).toBeCloseTo(1);
			// Straight out from the middle, whichever face the corner is of.
			for (const [a, b] of [[x, position!.getX(i)], [y, position!.getY(i)], [z, position!.getZ(i)]] as const) expect(a).toBeCloseTo(b / Math.sqrt(0.75));
		}
	});
});

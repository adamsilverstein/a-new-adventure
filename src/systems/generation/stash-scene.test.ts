import { describe, expect, it } from 'vitest';
import { lookFor } from '@art/index';
import { buildAncestorFigure } from './stash-scene';

describe('the grandfather flicker', () => {
	it('keeps the family colours: no tint, only a faint warm glow (#173)', () => {
		const ghost = buildAncestorFigure(lookFor(1, 1, 'old'));
		const [m] = ghost.materials;
		expect(m!.color.getHex()).toBe(0xffffff);
		expect(m!.vertexColors).toBe(true);
		const { r, g, b } = m!.emissive;
		expect(b).toBeLessThanOrEqual(r);
		expect(Math.max(r, g, b)).toBeLessThan(0.2);
		ghost.dispose();
	});
});

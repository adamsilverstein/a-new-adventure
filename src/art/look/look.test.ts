import { describe, expect, it } from 'vitest';
import { ocs, PAINTED_64 } from './palettes';
import { LOOKS } from './pixel-look';

describe('the painted set-piece look', () => {
	it('fits the Amiga limits: 12-bit colours, at most 64', () => {
		expect(PAINTED_64.length).toBeLessThanOrEqual(64);
		for (const hex of PAINTED_64) expect(ocs(hex)).toBe(hex);
	});

	it('has no outline, so faces and costumes keep their read', () => {
		expect(LOOKS.painted.outline).toBe(false);
	});
});

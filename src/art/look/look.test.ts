import { describe, expect, it } from 'vitest';
import { CHEST_64, ocs, PAINTED_64 } from './palettes';
import { LOOKS } from './pixel-look';

describe('the painted set-piece look', () => {
	it('fits the Amiga limits: 12-bit colours, at most 64', () => {
		expect(PAINTED_64.length).toBeLessThanOrEqual(64);
		expect(CHEST_64.length).toBeLessThanOrEqual(64);
		for (const hex of [...PAINTED_64, ...CHEST_64]) expect(ocs(hex)).toBe(hex);
	});

	it('keeps the card on the painted palette and gives the chest its own', () => {
		expect(LOOKS.painted.palette).toBe('painted64');
		expect(LOOKS.chest.palette).toBe('chest64');
		expect(CHEST_64.slice(0, PAINTED_64.length)).toEqual(PAINTED_64);
	});

	it('has no outline, so faces and costumes keep their read', () => {
		expect(LOOKS.painted.outline).toBe(false);
	});
});

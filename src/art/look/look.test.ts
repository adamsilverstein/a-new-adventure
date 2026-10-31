import { describe, expect, it } from 'vitest';
import { parseOptions } from '@core/options';
import { AMIGA_32, AMIGA_64, ocs, PAINTED_64 } from './palettes';

describe('look-dev palettes', () => {
	it('fit the Amiga limits: 12-bit colours, at most 32 or 64', () => {
		expect(AMIGA_32.length).toBeLessThanOrEqual(32);
		expect(AMIGA_64.length).toBeLessThanOrEqual(64);
		expect(PAINTED_64.length).toBeLessThanOrEqual(64);
		for (const hex of [...AMIGA_32, ...AMIGA_64, ...PAINTED_64]) expect(ocs(hex)).toBe(hex);
	});
});

describe('the look flag', () => {
	it('is off unless asked for, and ignored outside test builds', () => {
		expect(parseOptions('?seed=1', true).look).toBe('default');
		expect(parseOptions('?look=amiga', true).look).toBe('amiga');
		expect(parseOptions('?look=amiga', false).look).toBe('default');
	});
});

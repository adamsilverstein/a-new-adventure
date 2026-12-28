import { hourFor } from '@art/look/hours';
import type { GameContext } from '@core/context';
import { describe, expect, it } from 'vitest';
import { hourOf, isNight, leanOf } from './hour';

const ctx = (generation: number, hour: string | null = null) => ({ kingdom: { get: () => ({ seed: 9, generation }) }, options: { hour } }) as unknown as GameContext;

describe('the hour an heir lives in (#804)', () => {
	it('comes from the family\'s seed and the generation, so a reload keeps it', () => {
		for (const generation of [1, 2, 7]) expect(hourOf(ctx(generation))).toBe(hourFor(9, generation));
	});

	it('can be asked for in a test, and ignores what it doesn\'t know', () => {
		expect(hourOf(ctx(1, 'moon'))).toBe('moon');
		expect(hourOf(ctx(1, 'snow'))).toBe('day');
	});

	it('lights the village\'s windows by moonlight only', () => {
		expect(['day', 'dawn', 'rain', 'evening', 'moon'].filter((h) => isNight(ctx(1, h)))).toEqual(['moon']);
	});

	it('goes only part of the way in a guardian\'s room', () => {
		expect(leanOf('guardian-glade')).toBeLessThan(1);
		expect(leanOf('forest-edge')).toBe(1);
	});
});

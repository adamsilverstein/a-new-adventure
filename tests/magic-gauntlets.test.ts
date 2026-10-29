import { describe, expect, it } from 'vitest';
import { modsFor } from '../src/systems/magic/rules';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';

// Systems can't import each other, so this parity check lives outside src/systems.
describe('founder\'s gauntlets', () => {
	it('map to the finisher numbers player/ uses today', () => {
		const mods = modsFor({ 'founders-gauntlets': 1 });
		expect(mods.smashRadius).toBe(DEFAULT_TUNING.heavyRadiusScale);
		expect(mods.smashDamage).toBe(DEFAULT_TUNING.heavyDamageBonus);
	});
});

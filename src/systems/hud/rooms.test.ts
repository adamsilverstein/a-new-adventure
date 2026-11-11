import { describe, expect, it } from 'vitest';
import { areaSealIds, areaSealStands, isPerchedCaster } from './rooms';

describe('isPerchedCaster', () => {
	it("knows the river's perched casters by their spawn", () => {
		expect(isPerchedCaster('reed-shallows:caster-island', 'reed-shallows')).toBe(true);
		expect(isPerchedCaster('old-ford:caster-bank', 'old-ford')).toBe(true);
	});

	it('says no to other enemies, other rooms and unknown ids', () => {
		expect(isPerchedCaster('reed-shallows:nobody', 'reed-shallows')).toBe(false);
		expect(isPerchedCaster('old-ford:caster-bank', 'reed-shallows')).toBe(false);
		expect(isPerchedCaster('nowhere:caster', 'nowhere')).toBe(false);
	});
});

describe('areaSealStands', () => {
	it('finds each area its own seal', () => {
		expect(areaSealIds('guardian-glade')).toEqual(['seal-stone']);
		expect(areaSealIds('ruined-bridge')).toEqual(['river-seal']);
	});

	it('keeps the way to the river seal open after the forest seal broke', () => {
		const seals = { 'seal-stone': { broken: true } };
		expect(areaSealStands('guardian-glade', seals)).toBe(false);
		expect(areaSealStands('ruined-bridge', seals)).toBe(true);
		expect(areaSealStands('ruined-bridge', { ...seals, 'river-seal': { broken: true } })).toBe(false);
	});

	it('has no seal to point at in an unknown room', () => {
		expect(areaSealStands('nowhere', {})).toBe(false);
	});
});

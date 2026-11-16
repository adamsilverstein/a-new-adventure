import { describe, expect, it } from 'vitest';
import { isPerchedCaster } from './rooms';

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

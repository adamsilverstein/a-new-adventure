import { describe, expect, it } from 'vitest';
import { showsSeal } from './seals';

describe('sealed door look', () => {
	const intact = () => false;
	const broken = () => true;

	it('shows the seal slab on a shut door whose seal holds, while the river is open', () => {
		expect(showsSeal(true, true, 'seal-stone', intact)).toBe(true);
	});

	it('keeps the barricade in a release build, broken seal or not, since that door never opens there', () => {
		expect(showsSeal(false, true, 'seal-stone', intact)).toBe(false);
		expect(showsSeal(false, true, 'seal-stone', broken)).toBe(false);
	});

	it('shows no seal once it breaks, on a door with no seal, or on an open door', () => {
		expect(showsSeal(true, true, 'seal-stone', broken)).toBe(false);
		expect(showsSeal(true, true, null, intact)).toBe(false);
		expect(showsSeal(true, false, 'seal-stone', intact)).toBe(false);
	});
});

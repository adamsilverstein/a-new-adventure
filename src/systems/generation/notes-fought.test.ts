import { describe, expect, it } from 'vitest';
import { FOREST_A_NOTES } from './notes-forest-a';
import { FOREST_B_NOTES } from './notes-forest-b';

/**
 * `fought` counts any fight in the room, sword or spell, so a `.fought` line can't say the heir's own fire did it:
 * an heir with only a sword read "My fire took the bramble hedges" (#517).
 */
describe('fought notes', () => {
	const lines = Object.entries({ ...FOREST_A_NOTES, ...FOREST_B_NOTES }).filter(([key]) => key.endsWith('.fought'));

	it('has fought lines to check', () => {
		expect(lines.length).toBeGreaterThan(0);
	});

	it.each(lines)('%s does not credit the heir with fire', (_key, line) => {
		expect(line).not.toMatch(/\bmy fire\b|\bI (burned|burnt|set .* alight)\b/i);
	});
});

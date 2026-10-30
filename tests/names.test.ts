import { describe, expect, it } from 'vitest';
import { newKingdom } from '@core/kingdom';
import { heirNameFor } from '../src/systems/generation/rules';
import { WITNESS_NAMES } from '../src/systems/story/content/witnesses';

describe('names', () => {
	it('never gives a village witness an heir name, so a witness never talks to their namesake', () => {
		const heirs = new Set([newKingdom('k', 1).heir.name]);
		for (const seed of [1, 2, 3, 42, 1234]) for (let generation = 2; generation < 40; generation++) heirs.add(heirNameFor(seed, generation).split(' ')[0]!);
		for (const name of Object.values(WITNESS_NAMES)) for (const word of name.split(' ')) expect(heirs, name).not.toContain(word);
	});
});

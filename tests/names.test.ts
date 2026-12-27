import { describe, expect, it } from 'vitest';
import { newKingdom } from '@core/kingdom';
import { THIEF_NAMES } from '../src/systems/generation/grudge';
import { heirNameFor } from '../src/systems/generation/rules';
import { WITNESS_NAMES } from '../src/systems/story/content/witnesses';

describe('names', () => {
	it('never gives a village witness an heir name, so a witness never talks to their namesake', () => {
		const heirs = new Set([newKingdom('k', 1).heir.name]);
		for (const seed of [1, 2, 3, 42, 1234]) for (let generation = 2; generation < 40; generation++) heirs.add(heirNameFor(seed, generation).split(' ')[0]!);
		for (const name of Object.values(WITNESS_NAMES)) for (const word of name.split(' ')) expect(heirs, name).not.toContain(word);
	});

	it('gives the enemies that keep an heir\'s cape names of their own (#638)', () => {
		const all = Object.values(THIEF_NAMES).flatMap((byArea) => Object.values(byArea).flat());
		expect(new Set(all).size).toBe(all.length);
		const people = new Set([...Object.values(WITNESS_NAMES).flatMap((n) => n.split(' ')), newKingdom('k', 1).heir.name]);
		for (let generation = 2; generation < 60; generation++) people.add(heirNameFor(1, generation).split(' ')[0]!);
		for (const name of all) expect(people).not.toContain(name);
	});
});

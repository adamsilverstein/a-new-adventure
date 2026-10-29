import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../world/rooms';
import { buildFacts } from '../facts';
import { threeGenerations } from '../fixtures/three-generations';
import { placeholders, validateStorylets } from '../storylets';
import { STORYLETS, STORY_STRINGS } from '.';

describe('story content', () => {
	it('is valid', () => {
		expect(validateStorylets(STORYLETS, STORY_STRINGS)).toEqual([]);
	});

	it('only uses placeholders the facts provide', () => {
		const known = new Set([...Object.keys(buildFacts(threeGenerations(), ROOMS)), 'pouch', 'runRooms']);
		for (const s of STORYLETS) for (const name of placeholders(STORY_STRINGS[s.line] ?? '')) expect(known, `${s.id} uses {${name}}`).toContain(name);
	});

	it('says where the last heir fell in every chronicle line after a death', () => {
		for (const s of STORYLETS.filter((x) => x.channel === 'chronicle' && x.when.lastCause === 'died' && !x.when.lastPlace)) {
			expect(STORY_STRINGS[s.line], s.id).toContain('{lastPlace}');
		}
	});

	it('keeps lines short', () => {
		for (const [key, text] of Object.entries(STORY_STRINGS)) expect(text.length, key).toBeLessThanOrEqual(110);
	});
});

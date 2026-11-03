import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../world/rooms';
import { buildFacts } from '../facts';
import { threeGenerations } from '../fixtures/three-generations';
import { placeholders, validateStorylets } from '../storylets';
import { STORYLETS, STORY_STRINGS } from '.';
import { WITNESS_NAMES } from './witnesses';

describe('story content', () => {
	it('is valid', () => {
		expect(validateStorylets(STORYLETS, STORY_STRINGS)).toEqual([]);
	});

	/** Facts the snapshot always or sometimes has, plus the ones triggers add (room entry, talking). */
	const known = new Set([
		...Object.keys(buildFacts(threeGenerations(), ROOMS)),
		...['pouch', 'runRooms', 'lastRelicWaiting', 'lastFound', 'elderHeir', 'changedPlace', 'changedElsewhere', 'changedUnseen', 'stashHider', 'stashPlace'],
		...['here', 'hereState', 'cameFrom', 'hereChangedNow', 'relicHere', 'hereIsLastRoom', 'npc', 'npcId'],
	]);
	const perId = /^(room|visited|deaths|relic|item|guardian|seal):[\w-]+(:\w+)?$/;

	it('only uses placeholders the facts provide', () => {
		for (const s of STORYLETS) for (const name of placeholders(STORY_STRINGS[s.line] ?? '')) expect(known, `${s.id} uses {${name}}`).toContain(name);
	});

	it('only matches on facts the snapshot or a trigger provides', () => {
		for (const s of STORYLETS) for (const fact of Object.keys(s.when)) expect(known.has(fact) || perId.test(fact), `${s.id} matches on ${fact}`).toBe(true);
	});

	it('gives every named witness lines, and every line a named witness', () => {
		const roles = new Set(STORYLETS.filter((s) => s.channel === 'bark').map((s) => String(s.when.npc)));
		expect([...roles].sort()).toEqual(Object.keys(WITNESS_NAMES).sort());
	});

	it('gives every witness small talk, so talking always gets an answer', () => {
		const roles = new Set(STORYLETS.filter((s) => s.channel === 'bark').map((s) => s.when.npc));
		for (const role of roles) expect(STORYLETS.some((s) => s.when.npc === role && Object.keys(s.when).length === 1), String(role)).toBe(true);
	});

	it('names the place in every witness line about where the last heir fell', () => {
		for (const s of STORYLETS.filter((x) => x.channel === 'bark' && x.when.lastRoom)) expect(STORY_STRINGS[s.line], s.id).toContain('{lastPlace}');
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

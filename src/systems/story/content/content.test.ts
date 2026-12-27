import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { ROOMS } from '../../world/rooms';
import { buildFacts } from '../facts';
import { threeGenerations } from '../fixtures/three-generations';
import { pick, placeholders, validateStorylets } from '../storylets';
import { STORYLETS, STORY_STRINGS } from '.';
import { EXCLAIM_GRANDFATHERED, STORY_TOKENS, kindOf, lintLines, multiHeirPlaceOk, wordCount } from './lint';
import { WITNESS_NAMES } from './witnesses';

describe('story content', () => {
	it('is valid', () => {
		expect(validateStorylets(STORYLETS, STORY_STRINGS)).toEqual([]);
	});

	/** Facts the snapshot always or sometimes has, plus the ones triggers add (room entry, talking): lint.ts's STORY_TOKENS. */
	const known = STORY_TOKENS;

	it('knows every fact the snapshot builds as a token', () => {
		for (const fact of Object.keys(buildFacts(threeGenerations(), ROOMS)).filter((f) => /^\w+$/.test(f))) expect(STORY_TOKENS, fact).toContain(fact);
	});
	const perId = /^(room|visited|deaths|relic|item|guardian|seal|waystone):[\w-]+(:\w+)?$/;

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

	it('names the doorstep flowers only while world/ lays them there: the last heir fell (#666)', () => {
		// Change this and buildHouse in world/build.ts together.
		expect(STORYLETS.find((s) => s.id === 'place.home')!.when).toEqual({ here: 'village', lastCause: 'died' });
	});

	it('says where the last heir fell in every chronicle line after a death', () => {
		for (const s of STORYLETS.filter((x) => x.channel === 'chronicle' && x.when.lastCause === 'died' && !x.when.lastPlace)) {
			expect(STORY_STRINGS[s.line], s.id).toContain('{lastPlace}');
		}
	});

	it('draws the family line about twice as often as "the kingdom remembers" from generation 3 on (#323)', () => {
		// A death in a seen room with another seen room changed: the usual handoff since #295.
		const facts = { lastCause: 'died', lastPlace: 'market street', changedElsewhere: true, generation: 4 };
		const drawn: Record<string, number> = {};
		// The rng index.ts forks for a generation's card.
		for (let seed = 1; seed <= 3000; seed++) {
			const id = pick(STORYLETS, 'chronicle', facts, {}, 4, new Rng(seed).fork('story:4:chronicle:0'))!.id;
			drawn[id] = (drawn[id] ?? 0) + 1;
		}
		expect(Object.keys(drawn).sort()).toEqual(['chronicle.elders', 'chronicle.remembers']);
		const ratio = drawn['chronicle.elders']! / drawn['chronicle.remembers']!;
		expect(ratio).toBeGreaterThan(1.7);
		expect(ratio).toBeLessThan(2.3);
	});

	it('follows the style guide (docs/STYLE-GUIDE.md)', () => {
		expect(lintLines(STORY_STRINGS)).toEqual([]);
	});

	it('only grandfathers lines that still exist', () => {
		for (const key of EXCLAIM_GRANDFATHERED) expect(STORY_STRINGS[key], key).toContain('!');
	});
});

describe('style guide lint', () => {
	const rules = (strings: Record<string, string>) => lintLines(strings).map((p) => `${p.key} ${p.rule}`);

	it('sorts keys into kinds', () => {
		expect(['story.elder.hello', 'story.chronicle.fell', 'story.place.home', 'story.npc.elder', 'note.died', 'note.founder.author', 'item.lodestone', 'item.lodestone.desc', 'item.lodestone.tree', 'tell.flooded', 'room.village', 'prompt.talk', 'hud.x'].map(kindOf)).toEqual(
			['bark', 'chronicle', 'place', 'name', 'note', 'name', 'item-name', 'item-find', 'item-tree', 'tell', 'name', 'prompt', 'other'],
		);
	});

	it('allows {others} in a note only on the river\'s turn line, which is the one that fills it (#359)', () => {
		expect(rules({ 'note.turn.flood.more': 'The river has flooded in the {room} and {others} other places.' })).toEqual([]);
		expect(lintLines({ 'note.change.weir.flooded': 'The weir and {others} other places are under water.' }).map((p) => p.message)).toEqual(['{others} is not a token a note may use']);
	});

	it('counts a token as one word', () => {
		expect(wordCount('{lastHeir} fell in the {lastPlace}.')).toBe(5);
		expect(wordCount('Ten - and more.')).toBe(3);
	});

	it('catches each mechanical rule', () => {
		expect(rules({ 'story.elder.a': 'The ford \u2014 gone.' })).toEqual(['story.elder.a banned-char']);
		expect(rules({ 'story.elder.a': 'The ford is gone!' })).toEqual(['story.elder.a exclaim']);
		expect(rules({ 'story.child.a': 'The ford is gone!' })).toEqual([]);
		expect(rules({ 'story.fisher-child.a': 'A fish!' })).toEqual([]);
		expect(rules({ 'story.childminder.a': 'A fish!' })).toEqual(['story.childminder.a exclaim']);
		for (const us of ['The water is gray.', 'A discolored sail.', 'The harbor is calm.', 'A traveler waits.', 'Mind the ax.', 'It has gotten cold.', 'A cozy hut.', 'The river will smolder.', 'They organized the ferry.', 'Analyze the ford.']) {
			expect(rules({ 'story.elder.a': us }), us).toEqual(['story.elder.a spelling']);
		}
		expect(rules({ 'story.elder.a': 'Take the prize, then seize the day, whatever its size.' })).toEqual([]);
		expect(rules({ 'story.elder.a': 'The boat capsized. Organise the oars.' })).toEqual([]);
		for (const gore of ['There was blood on the bank.', 'Aldric died here.', 'The dead keep watch.', 'The troll slew them.']) {
			expect(rules({ 'story.elder.a': gore }), gore).toEqual(['story.elder.a avoid']);
		}
		expect(rules({ 'story.elder.a': 'The Old Stag was slain.' })).toEqual(['story.elder.a avoid']);
		expect(rules({ 'story.elder.slain': 'The Old Stag was slain.', 'story.troll.felled': 'The family felled the troll.' })).toEqual([]);
		expect(rules({ 'item.x.desc': 'Recovered coins pay 25% more.' })).toEqual(['item.x.desc digits']);
		expect(rules({ 'tell.x': 'Flooded.', 'room.x': 'Weir.' })).toEqual(['tell.x punctuation', 'room.x punctuation']);
		expect(rules({ 'story.elder.a': 'The ford is gone' })).toEqual(['story.elder.a punctuation']);
		expect(rules({ 'story.elder.a': 'The {Ford} is gone.' })).toEqual(['story.elder.a token']);
		expect(rules({ 'story.elder.a': 'The {ford is gone.' })).toEqual(['story.elder.a token']);
		expect(rules({ 'story.elder.a': 'The ford is gone.', 'story.child.b': 'The ford is gone.' })).toEqual(['story.child.b duplicate']);
		expect(rules({ 'item.x': 'A very old bent nail' })).toEqual(['item.x length']);
		expect(rules({ 'item.x.desc': 'Your dash carries much further over water, mud, reeds, stones and every gap.' })).toEqual(['item.x.desc length']);
		expect(rules({ 'story.elder.a': Array.from({ length: 26 }, () => 'go').join(' ') + '.' })).toEqual(['story.elder.a length']);
	});

	it('checks tokens against the set for each kind of line', () => {
		expect(lintLines({ 'story.elder.a': '{heir} and {troll}.' }, new Set(['heir'])).map((p) => p.message)).toEqual(['{troll} is not a token a bark may use']);
		expect(rules({ 'story.elder.a': '{lastHeir} paid {toll}.', 'note.change.weir.flooded': 'The {room} flooded.' })).toEqual([]);
		// A note is written by the heir before, and only knows its room.
		expect(rules({ 'note.change.weir.flooded': '{lastHeir} saw the {room} flood.', 'item.x.tree': 'Found by {heir}.', 'tell.x': '{room}' })).toEqual([
			'note.change.weir.flooded token',
			'item.x.tree token',
			'tell.x token',
		]);
	});

	it('gives the last place to the last heir alone in a line naming several (#34 F10)', () => {
		// The line AI2 read as both heirs falling in the market street.
		expect(multiHeirPlaceOk('First {heirLine} in the {lastPlace}.')).toBe(false);
		expect(multiHeirPlaceOk('First {heirLine}. They fell in the {lastPlace}.')).toBe(false);
		expect(multiHeirPlaceOk('{deaths} heirs fell in the {lastPlace}.')).toBe(false);
		expect(multiHeirPlaceOk('First {heirLine}, who fell in the {lastPlace}. Now the tale is {heir}\'s to carry.')).toBe(true);
		expect(multiHeirPlaceOk('{deaths} heirs now. {lastHeir} fell in the {lastPlace}.')).toBe(true);
		// {lastHeir} anywhere in the sentence isn't enough: it must own the place.
		expect(multiHeirPlaceOk('First {heirLine} in the {lastPlace}, and {lastHeir} is missed.')).toBe(false);
		expect(multiHeirPlaceOk('{lastHeir} and {founder} both loved the {lastPlace}.')).toBe(false);
		expect(multiHeirPlaceOk('{stashHider} hid coins where {lastHeir} fell, in the {lastPlace}.')).toBe(true);
		expect(multiHeirPlaceOk('{elderHeir} walked the {lastPlace} first.')).toBe(false);
		expect(multiHeirPlaceOk('First {heirLine}, who loved the {lastPlace}.')).toBe(false);
		expect(multiHeirPlaceOk('First {heirLine}, who was lost in the {lastPlace}.')).toBe(true);
		expect(multiHeirPlaceOk('{lastHeir} fell in the {lastPlace}.')).toBe(true);
		expect(rules({ 'story.chronicle.x': 'First {heirLine} in the {lastPlace}.' })).toEqual(['story.chronicle.x multi-heir']);
	});
});

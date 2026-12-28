import { describe, expect, it } from 'vitest';
import { registerNoArticle, registerPrepositions, registerStrings, t } from '@core/strings';
import type { Stash } from '@core/kingdom';
import { NAME_PREPOSITIONS, NO_ARTICLE_NAMES, ROOMS } from '../world/rooms';
import { STRINGS } from './notes';
import { SHORT_NOTE_WORDS, SHORT_STRINGS, openingOf, shortNote } from './notes-short';
import type { RoomChange } from './rules';

/** Each room's name as world/ gives it, near enough for counting words. */
const NAMES = Object.fromEntries(Object.values(ROOMS).map((r) => [r.name, (r.id[0]!.toUpperCase() + r.id.slice(1)).replace(/-/g, ' ')]));

registerStrings({ ...NAMES, ...STRINGS, ...SHORT_STRINGS });
registerPrepositions(NAME_PREPOSITIONS);
registerNoArticle(NO_ARTICLE_NAMES);

const words = (text: string): number => text.split(/\s+/).length;
const change = (roomId: string, stateId: string, reason: RoomChange['reason'] = 'time'): RoomChange => ({ roomId, stateId, reason });
const stash = (over: Partial<Stash>): Stash => ({ id: 's', roomId: 'old-shrine', itemId: 'family-blade', opened: false, opensFrom: 4, hiddenBy: { name: 'Aldric', generation: 2 }, ...over }) as Stash;
/** Every state a room can move to. */
const STATES = Object.values(ROOMS).flatMap((room) => Object.keys(room.states).filter((id) => id !== 'base').map((id) => [room.id, id] as const));

describe('shortNote (#634)', () => {
	it('says where they fell and one thing that changed', () => {
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [change('pot-corridor', 'collapsed')] })).toBe('I fell at the weir. In the pot corridor, the floor has caved in. Dash across.');
	});

	it('does not name the place twice when the room they fell in is the one that changed', () => {
		expect(shortNote(ROOMS, { fellIn: 'pot-corridor', changes: [change('pot-corridor', 'collapsed', 'died')] })).toBe('I fell in the pot corridor. The floor has caved in. Dash across.');
	});

	it('puts a way opened before a danger, and a danger before the rest', () => {
		const rest = change('swarm-hive', 'scorched');
		const danger = change('well-yard', 'flooded');
		const open = change('thorn-maze', 'scorched');
		// Minnow's boat (#724) saves the next heir more than any room's change.
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [rest, danger, open], boat: true })).toBe("I fell at the weir. Minnow's boat waits at the willow gate. Row it to the fisher's hut.");
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [rest, danger, open] })).toContain('In the thorn maze, fire burned a road through.');
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [rest, danger] })).toContain('In the well yard, the well burst.');
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [rest] })).toContain('At the swarm hive, the hive tree burned out.');
		// The river's turn counts like any change.
		expect(shortNote(ROOMS, { fellIn: 'weir', changes: [danger], turn: [change('stepping-stones', 'silted')] })).toContain('On the stepping stones, a sandbar has risen.');
	});

	it('tells of the forest seal and an ancestor chest that opens now, but not of one that stays shut while a way is open', () => {
		expect(shortNote(ROOMS, { fellIn: 'seal-stone', seals: ['seal-stone'], changes: [change('well-yard', 'flooded')] })).toBe('I fell at the seal stone. I broke the forest seal. The village waystone takes you there now.');
		expect(shortNote(ROOMS, { fellIn: 'weir', generation: 3, stashes: [stash({})], seals: ['seal-stone'] })).toBe("I fell at the weir. Aldric's blade lies at the old shrine. Its chest opens for you.");
		const hidden = { fellIn: 'weir', generation: 2, stashes: [stash({})] };
		expect(shortNote(ROOMS, hidden)).toBe('I fell at the weir. I hid the family blade at the old shrine, for your child.');
		expect(shortNote(ROOMS, { ...hidden, seals: ['seal-stone'] })).not.toContain('blade');
		expect(shortNote(ROOMS, { fellIn: 'weir', generation: 3, stashes: [stash({ opened: true })] })).not.toContain('blade');
	});

	it('still has something to say when nothing changed, and when they came home', () => {
		expect(shortNote(ROOMS, { fellIn: 'weir' })).toBe('I fell at the weir. Go further than I did.');
		expect(shortNote(ROOMS, { fellIn: null, home: true, changes: [change('otter-holt', 'cleared')] })).toMatch(/^I came home\. Keep the shield\. At the otter holt, break both walls/);
	});

	it.each(STATES)('has a line of its own for %s %s', (roomId, stateId) => {
		const line = SHORT_STRINGS[`note.short.${roomId}.${stateId}`];
		expect(line).toBeTruthy();
		expect(words(line!)).toBeLessThanOrEqual(10);
	});

	it(`is never over ${SHORT_NOTE_WORDS} words, wherever they fell and whatever changed`, () => {
		const long: string[] = [];
		const check = (text: string) => words(text) > SHORT_NOTE_WORDS && long.push(`${words(text)}: ${text}`);
		for (const [roomId, stateId] of STATES) {
			for (const fellIn of Object.keys(ROOMS)) check(shortNote(ROOMS, { fellIn, changes: [change(roomId, stateId)] }));
			check(shortNote(ROOMS, { fellIn: null, home: true, changes: [change(roomId, stateId)] }));
		}
		for (const fellIn of Object.keys(ROOMS)) {
			for (const seal of ['seal-stone', 'river-seal']) check(shortNote(ROOMS, { fellIn, seals: [seal] }));
			for (const generation of [2, 3]) check(shortNote(ROOMS, { fellIn, generation, stashes: [stash({})] }));
		}
		expect([...new Set(long)]).toEqual([]);
	});
});

describe('openingOf', () => {
	it('keeps the founder whole and cuts an older letter at a sentence', () => {
		expect(openingOf(t('note.founder'))).toBe(t('note.founder'));
		const old = 'I fell in the bramble path. The bramble hedges burned down to stumps. Brambles have crept over the pot trail at the forest edge. The gauntlets are yours now.';
		expect(openingOf(old)).toBe('I fell in the bramble path. The bramble hedges burned down to stumps.');
	});
});

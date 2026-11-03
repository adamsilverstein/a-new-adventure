import { describe, expect, it } from 'vitest';
import { newKingdom, type KingdomSave, type RoomRecord } from '@core/kingdom';
import { registerStrings, t } from '@core/strings';
import { ROOMS } from '../world/rooms';
import { STORYLETS, STORY_STRINGS } from './content';
import { chronicleChanges } from './content/chronicle';
import { buildFacts, countWord, heirLine, lineVars } from './facts';
import { matches as cond, type Facts, type Storylet } from './storylets';

registerStrings(STORY_STRINGS);
registerStrings({
	'room.village': 'Village',
	'room.well-yard': 'Well yard',
	'room.market-street': 'Market street',
	'room.hunter-blind': "Hunter's blind",
	'room.bramble-path': 'Bramble path',
});

const room = (stateId: string, changedInGeneration: number, visited: boolean): RoomRecord => ({ stateId, changedInGeneration, visited, cleared: [], scuffs: [] });

/**
 * AI2's kingdom at the gen 4 card (#212): Aldric and Jory fell in the well
 * yard, Osric in the market street. The hunter's blind changed too, but no
 * heir has been there.
 */
function ai2Gen4(): KingdomSave {
	const save = newKingdom('ai2', 5);
	return {
		...save,
		generation: 4,
		heir: { name: 'Fenna', generation: 4 },
		rooms: {
			village: room('base', 0, true),
			'well-yard': room('overgrown', 3, true),
			'market-street': room('opened-wall', 4, true),
			'hunter-blind': room('overgrown', 4, false),
		},
		history: [
			{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'well-yard', coinsBanked: 6, coinsLost: 2 },
			{ generation: 2, heirName: 'Jory', cause: 'died', roomId: 'well-yard', coinsBanked: 0, coinsLost: 2 },
			{ generation: 3, heirName: 'Osric', cause: 'died', roomId: 'market-street', coinsBanked: 0, coinsLost: 5 },
		],
	};
}

const line = (key: string, facts: Facts) => t(key, lineVars(facts));
const storylet = (id: string) => STORYLETS.find((s) => s.id === id)!;
const matches = (s: Storylet, facts: Facts) => Object.entries(s.when).every(([name, c]) => cond(c, facts[name]));

describe('family story text (#212)', () => {
	it('names every heir on the gen 4 card and gives the place to the last one only', () => {
		const facts = buildFacts(ai2Gen4(), ROOMS);
		expect(matches(storylet('chronicle.elders'), facts)).toBe(true);
		expect(line('story.chronicle.elders', facts)).toBe("First Aldric, then Jory, then Osric, who fell in the market street. Now the tale is Fenna's to carry.");
	});

	it("keeps Aldric in Rowena's and Maren's lines", () => {
		const facts = buildFacts(ai2Gen4(), ROOMS);
		expect(line('story.widow.elders', facts)).toBe('Aldric, then Jory, then Osric, and now Fenna. The family tree grows a new branch.');
		expect(line('story.elder.elders', facts)).toContain('Aldric, then Jory, then Osric');
	});

	it('counts the middle of a long line instead of naming everyone', () => {
		const names = ['Aldric', 'Jory', 'Osric', 'Fenna', 'Bram', 'Wren'];
		const history = names.map((heirName, i) => ({ generation: i + 1, heirName, cause: 'died' as const, roomId: 'village', coinsBanked: 0, coinsLost: 0 }));
		expect(heirLine(history)).toBe('Aldric, then 4 more, then Wren');
		expect(heirLine(history.slice(0, 4))).toBe('Aldric, then Jory, then Osric, then Fenna');
	});

	it('names one heir once when they bank and fall in the same generation', () => {
		const history = [
			{ generation: 1, heirName: 'Aldric', cause: 'banked' as const, roomId: 'village', coinsBanked: 5, coinsLost: 0 },
			{ generation: 1, heirName: 'Aldric', cause: 'died' as const, roomId: 'village', coinsBanked: 0, coinsLost: 0 },
			{ generation: 2, heirName: 'Jory', cause: 'died' as const, roomId: 'village', coinsBanked: 0, coinsLost: 0 },
		];
		expect(heirLine(history)).toBe('Aldric, then Jory');
	});

	it('only names a changed room the map can show, and owns up to the unseen one without a name', () => {
		const facts = buildFacts(ai2Gen4(), ROOMS);
		expect(facts.changedPlace).toBe('market street');
		expect(facts.changedOthers).toBe(0);
		expect(facts.changedUnseen).toBe(1);
		// Osric fell there, so the lines tying a death to a change elsewhere stay quiet.
		expect(facts.changedElsewhere).toBeUndefined();
		expect(matches(storylet('chronicle.remembers'), facts)).toBe(false);
		const text = chronicleChanges(t('story.chronicle.twice'), facts).map((key) => line(key, facts));
		expect(text).toEqual(['The market street has changed.', 'Somewhere no heir has been, something has changed too.']);
		expect(text.join(' ')).not.toContain("hunter's blind");
	});

	it('says something changed somewhere unseen when no changed room is known', () => {
		const save = ai2Gen4();
		save.rooms['market-street'] = room('base', 0, true);
		const facts = buildFacts(save, ROOMS);
		expect(facts.changedPlace).toBeUndefined();
		expect(chronicleChanges(t('story.chronicle.fell'), facts)).toEqual(['story.chronicle.changed.unseen-only']);
		// The lines that tie a death to a named change stay quiet.
		expect(matches(storylet('chronicle.remembers'), facts)).toBe(false);
		expect(matches(storylet('elder.changed'), { ...facts, npc: 'elder' })).toBe(false);
	});

	it('spells out the count when a room has taken more than one of the family (#235)', () => {
		const facts = { ...buildFacts(ai2Gen4(), ROOMS), lastRoomDeaths: 2, lastRoomDeathsWord: countWord(2) };
		expect(line('story.place.fell-here-again', facts)).toBe('Two of the family have fallen here now, Osric the latest.');
		expect([countWord(10), countWord(11)]).toEqual(['Ten', 'More than ten']);
	});

	it('has more than one way to say where the last heir fell', () => {
		const facts = { ...buildFacts(ai2Gen4(), ROOMS), hereIsLastRoom: true };
		const lines = STORYLETS.filter((s) => s.channel === 'place' && s.when.hereIsLastRoom && Object.keys(s.when).length === 2 && matches(s, facts));
		expect(new Set(lines.map((s) => STORY_STRINGS[s.line])).size).toBeGreaterThanOrEqual(3);
	});
});

import { describe, expect, it } from 'vitest';
import type { KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import { ROOMS } from '../../world/rooms';
import { buildFacts } from '../facts';
import { threeGenerations } from '../fixtures/three-generations';
import { matches, pick, placeholders, type Facts, type StoryChannel, type Storylet } from '../storylets';
import { STORYLETS, STORY_STRINGS } from '.';

/** Every line the channel can pick for these facts: the top-salience matches, over many rolls. */
function picks(channel: StoryChannel, facts: Facts): string[] {
	const sayable = (s: { line: string }) => placeholders(STORY_STRINGS[s.line] ?? '').every((p) => p in facts);
	const ids = new Set<string>();
	for (let seed = 1; seed <= 200; seed++) {
		const s = pick(STORYLETS, channel, facts, {}, Number(facts.generation), new Rng(seed), sayable);
		if (s) ids.add(s.id);
	}
	return [...ids].sort();
}

/** The third heir, after Brenna fell in `roomId`. */
function fellIn(roomId: string, edit: (s: KingdomSave) => void = () => {}): KingdomSave {
	const save = threeGenerations();
	save.history[1] = { ...save.history[1]!, roomId, coinsLost: 0 };
	save.relics = [];
	save.stashes = [];
	save.seals = { 'seal-stone': { broken: true, generation: 2, heirName: 'Brenna', outcome: 'spared' } };
	edit(save);
	return save;
}

describe('river lines', () => {
	it('builds the river facts: the turn, the room it names and deaths in the area', () => {
		const save = fellIn('mill-race', (s) => {
			s.rooms['fishers-hut'] = { stateId: 'high', changedInGeneration: 3, visited: false, cleared: [], scuffs: [] };
			s.rooms['heron-island'] = { stateId: 'high', changedInGeneration: 3, visited: true, cleared: [], scuffs: [] };
			s.regionEvents = [{ area: 'river', kind: 'flood', generation: 3, rooms: ['heron-island', 'fishers-hut'] }];
		});
		// fishers-hut comes first by id, but no heir has seen it, so it isn't named.
		expect(buildFacts(save, ROOMS)).toMatchObject({ riverTurn: 'flood', riverTurnPlace: 'room.heron-island', lastRiverTurn: 'flood', riverTurns: 1, lastArea: 'river', lastAreaDeaths: 1 });
	});

	it('leaves the turn out a generation later, keeping the last kind', () => {
		const save = fellIn('mill-race', (s) => {
			s.regionEvents = [{ area: 'river', kind: 'flood', generation: 2, rooms: ['weir'] }];
		});
		const f = buildFacts(save, ROOMS);
		expect(f.riverTurn).toBeUndefined();
		expect(f.riverTurnPlace).toBeUndefined();
		expect(f.lastRiverTurn).toBe('flood');
	});

	it('marks the first death on the river on the card, and river lines after that', () => {
		expect(picks('chronicle', buildFacts(fellIn('mill-race'), ROOMS))).toEqual(['chronicle.river.first']);
		const again = fellIn('mill-race', (s) => {
			s.history[0] = { ...s.history[0]!, roomId: 'reed-shallows' };
		});
		expect(picks('chronicle', buildFacts(again, ROOMS))).toEqual(['chronicle.river.fell', 'chronicle.river.fell-alt']);
	});

	it("announces the river's turn on the card, naming a room an heir has seen", () => {
		const turn = (visited: boolean, kind: 'flood' | 'silt') =>
			buildFacts(
				fellIn('mill-race', (s) => {
					s.history[0] = { ...s.history[0]!, roomId: 'reed-shallows' };
					s.rooms['weir'] = { stateId: kind, changedInGeneration: 3, visited, cleared: [], scuffs: [] };
					s.regionEvents = [{ area: 'river', kind, generation: 3, rooms: ['weir'] }];
				}),
				ROOMS,
			);
		expect(picks('chronicle', turn(true, 'flood'))).toEqual(['chronicle.river.flood-seen', 'chronicle.river.flood-seen-alt']);
		expect(picks('chronicle', turn(false, 'flood'))).toEqual(['chronicle.river.flood']);
		expect(picks('chronicle', turn(true, 'silt'))).toEqual(['chronicle.river.silt-seen']);
		expect(picks('chronicle', turn(false, 'silt'))).toEqual(['chronicle.river.silt']);
	});

	it('says the bridge answered the troll', () => {
		const bridge = (stateId: string, troll: { spared?: number; slain?: number; paid?: number }) =>
			buildFacts(
				fellIn('toll-house', (s) => {
					s.history[0] = { ...s.history[0]!, roomId: 'reed-shallows' };
					s.rooms['ruined-bridge'] = { stateId, changedInGeneration: 3, visited: true, cleared: [], scuffs: [] };
					s.guardians.troll = { met: [2], fought: 1, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'wary', ...troll };
				}),
				ROOMS,
			);
		expect(picks('chronicle', bridge('mended', { spared: 1 }))).toEqual(['chronicle.river.mended-spared']);
		expect(picks('chronicle', bridge('mended', { paid: 1 }))).toEqual(['chronicle.river.mended-paid']);
		expect(picks('chronicle', bridge('fallen', { slain: 1 }))).toEqual(['chronicle.river.fallen']);
	});

	it("keeps the Old Stag's lines to the stag: sparing the troll is not sparing the stag", () => {
		const facts = buildFacts(
			fellIn('toll-house', (s) => {
				s.guardians = {
					'old-stag': { met: [1], fought: 1, spared: 0, slain: 1, paid: 0, gifted: false, lastOutcome: 'slain', disposition: 'hostile' },
					troll: { met: [2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'spared', disposition: 'friendly' },
				};
			}),
			ROOMS,
		);
		const holds = (s: Storylet) => Object.entries(s.when).every(([fact, cond]) => fact === 'npc' || matches(cond, facts[fact]));
		const stagSpared = STORYLETS.filter((s) => s.channel === 'bark' && s.id.endsWith('.spared') && STORY_STRINGS[s.line]?.includes('Old Stag'));
		expect(stagSpared.map((s) => s.id).sort()).toEqual(['child.spared', 'elder.spared', 'widow.spared', 'woodcutter.spared']);
		for (const s of stagSpared) expect(holds(s), s.id).toBe(false);
		expect(holds(STORYLETS.find((s) => s.id === 'elder.slain')!)).toBe(true);
		expect(holds(STORYLETS.find((s) => s.id === 'elder.river.spared')!)).toBe(true);
	});

	it('gives each river witness a line about the last heir falling on the river', () => {
		const facts = { ...buildFacts(fellIn('reed-shallows'), ROOMS), here: 'mill-race' };
		for (const role of ['ferryman', 'miller', 'miller-child', 'fisher-child']) {
			const said = picks('bark', { ...facts, npc: role });
			expect(said.length, role).toBeGreaterThan(0);
			for (const id of said) expect(STORY_STRINGS[`story.${id}`], id).toContain('{lastPlace}');
		}
	});

	it("tells the family of Minnow's boat before anything else (#724)", () => {
		const hut = { stateId: 'base' as const, changedInGeneration: 0, visited: true, firstVisitedIn: 1, cleared: [], scuffs: [] };
		const next = buildFacts(fellIn('mill-race', (s) => void (s.rooms['fishers-hut'] = hut)), ROOMS);
		// Even where the river has just changed the bank.
		for (const hereState of ['base', 'overgrown', 'flooded'])
			for (const changed of [{}, { hereChangedNow: true }] as Facts[]) expect(picks('place', { ...next, here: 'willow-gate', hereState, ...changed }), hereState).toEqual(['place.boat']);

		// The first heir at the hut hears of it from Minnow, not first of the chest.
		const first = threeGenerations();
		first.generation = 1;
		first.history = [];
		first.relics = [];
		first.rooms = { 'willow-gate': { ...hut }, 'fishers-hut': hut };
		expect(picks('bark', { ...buildFacts(first, ROOMS), here: 'fishers-hut', npc: 'fisher-child' })).toEqual(['fisher-child.boat']);
		// Nor of who fell on the way, where it took the family a few lives to get here.
		const late = fellIn('fishers-hut', (s) => void (s.rooms['fishers-hut'] = { ...hut, firstVisitedIn: 3 }));
		expect(picks('bark', { ...buildFacts(late, ROOMS), here: 'fishers-hut', npc: 'fisher-child' })).toEqual(['fisher-child.boat']);
	});
});

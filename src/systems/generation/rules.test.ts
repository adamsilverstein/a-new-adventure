import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { registerPrepositions, registerStrings } from '@core/strings';
import type { RoomRecord } from '@core/kingdom';
import type { ChangeReason, GuardianOutcome } from '@core/types';
import { NAME_PREPOSITIONS, RIVER_NAMES, ROOMS as GAME_ROOMS, type RoomDef, type RoomStateDef } from '../world/rooms';
import { STRINGS, guardianForms, heirNote, sealsBrokenBy, tellTurn } from './notes';
import { BRAMBLES_PER_SMASH, EMBER_PER_FIGHT, GUARDIAN_ROOMS, MIN_CHANGES, ageFor, chooseChanges, deedScore, emptyDeeds, guardianDeed, heirNameFor, reasonFor, reservedState, type RoomDeeds } from './rules';

const state = (label: string, tell = true, extra: Partial<RoomStateDef> = {}): RoomStateDef => ({
	label,
	...(tell ? { tell: { kind: 'flooded' as const, label: 'tell.flooded' } } : {}),
	blocks: [],
	props: [],
	spawns: [],
	...extra,
});

const record = (stateId: string, changedInGeneration = 2): RoomRecord => ({ stateId, changedInGeneration, visited: true, cleared: [], scuffs: [] });

const room = (id: string, variant?: string): RoomDef => ({
	id,
	name: `room.${id}`,
	area: 'village',
	size: { width: 10, depth: 10 },
	spawn: { x: 0, z: 0 },
	doors: [],
	states: { base: state('base', false), ...(variant ? { [variant]: state(variant) } : {}) },
});

const ROOMS: Record<string, RoomDef> = Object.fromEntries(
	[room('village'), room('pot-corridor', 'collapsed'), room('well-yard', 'flooded'), room('market-street', 'opened-wall'), room('chapel', 'scorched')].map((r) => [r.id, r]),
);

const deeds = (d: Partial<RoomDeeds>): RoomDeeds => ({ ...emptyDeeds(), ...d });

describe('chooseChanges', () => {
	it('always changes at least two rooms, even when the heir did nothing', () => {
		const changes = chooseChanges({ rooms: ROOMS, records: {}, deeds: {}, generation: 2, rng: new Rng(1) });
		expect(changes).toHaveLength(2);
		for (const c of changes) {
			expect(c.reason).toBe('time');
			expect(c.stateId).not.toBe('base');
			expect(c.roomId).not.toBe('village');
		}
	});

	it('changes the room the heir died in, for that reason', () => {
		for (let seed = 1; seed < 20; seed++) {
			const changes = chooseChanges({ rooms: ROOMS, records: {}, deeds: { 'well-yard': deeds({ died: true }) }, generation: 2, rng: new Rng(seed) });
			expect(changes[0]).toEqual({ roomId: 'well-yard', from: 'base', stateId: 'flooded', reason: 'died' });
		}
	});

	it('ranks rooms by deeds and changes up to three when the heir left a mark on three', () => {
		const changes = chooseChanges({
			rooms: ROOMS,
			records: {},
			deeds: {
				'pot-corridor': deeds({ smashed: 6, visited: true }),
				'market-street': deeds({ died: true }),
				chapel: deeds({ visited: true }),
				'well-yard': deeds({ fought: 1 }),
			},
			generation: 2,
			rng: new Rng(3),
		});
		expect(changes.map((c) => [c.roomId, c.reason])).toEqual([
			['market-street', 'died'],
			['pot-corridor', 'smashed'],
			['well-yard', 'fought'],
		]);
	});

	it('never rerolls a room that already changed', () => {
		const records = { 'well-yard': record('flooded') };
		const changes = chooseChanges({ rooms: ROOMS, records, deeds: { 'well-yard': deeds({ died: true }) }, generation: 3, rng: new Rng(1) });
		expect(changes.map((c) => c.roomId)).not.toContain('well-yard');
		expect(changes).toHaveLength(2);
	});

	it('is deterministic for the same seed and deeds', () => {
		const run = () => chooseChanges({ rooms: ROOMS, records: {}, deeds: {}, generation: 2, rng: new Rng(42) });
		expect(run()).toEqual(run());
	});

	it('changes only once per room per generation', () => {
		for (let seed = 1; seed < 30; seed++) {
			const changes = chooseChanges({ rooms: CHAINED, records: {}, deeds: { glade: deeds({ died: true, smashed: 3 }) }, generation: 9, rng: new Rng(seed) });
			expect(new Set(changes.map((c) => c.roomId)).size).toBe(changes.length);
		}
	});

	it('respects minGeneration', () => {
		const late = room('cellar', 'sunk');
		late.states.sunk = { ...late.states.sunk!, minGeneration: 5 };
		const changes = chooseChanges({ rooms: { cellar: late }, records: {}, deeds: { cellar: deeds({ died: true }) }, generation: 2, rng: new Rng(1) });
		expect(changes).toEqual([]);
	});
});

describe('heirNameFor', () => {
	it('is stable per seed, unique until the list runs out, then numbered', () => {
		expect(heirNameFor(9, 2)).toBe(heirNameFor(9, 2));
		const names = Array.from({ length: 15 }, (_, i) => heirNameFor(9, i + 2));
		expect(new Set(names).size).toBe(15);
		expect(heirNameFor(9, 17)).toBe(`${names[0]} II`);
	});
});

describe('heirNote', () => {
	it('names where the heir fell and what changed, in their voice', () => {
		registerStrings({ ...STRINGS, 'room.well-yard': 'Well yard', 'room.chapel': 'Chapel' });
		const text = heirNote(ROOMS, 'well-yard', [
			{ roomId: 'well-yard', stateId: 'flooded', reason: 'died' },
			{ roomId: 'chapel', stateId: 'scorched', reason: 'time' },
		]);
		expect(text).toBe('I fell in the well yard. The well burst over the place I fell. The yard is under water. The chapel has changed since I passed. The gauntlets are yours now.');
	});

	it.each([
		['slain', 'fallen', 'cairn', /felled the troll/g],
		['spared', 'mended', 'garden', /spared the troll/g],
		['paid', 'mended', 'garden', /paid the troll/g],
	] as const)('names a %s troll once, though the bridge and its foot both change (#340)', (reason, bridge, foot, deed) => {
		registerStrings(STRINGS);
		const text = heirNote(GAME_ROOMS, null, [
			{ roomId: 'ruined-bridge', stateId: bridge, reason },
			{ roomId: 'bridge-foot', stateId: foot, reason },
		]);
		expect(text.match(deed)).toHaveLength(1);
		expect(text).toContain('at the bridge foot');
	});

	it('tells the troll\'s deed before the bridge foot, even when the heir fell at the foot (#340)', () => {
		registerStrings(STRINGS);
		// The room the heir fell in ranks first in changes; the note still leads with the troll.
		const text = heirNote(GAME_ROOMS, 'bridge-foot', [
			{ roomId: 'bridge-foot', stateId: 'cairn', reason: 'slain' },
			{ roomId: 'ruined-bridge', stateId: 'fallen', reason: 'slain' },
		]);
		expect(text.indexOf('I felled the troll')).toBeGreaterThan(-1);
		expect(text.indexOf('I felled the troll')).toBeLessThan(text.indexOf("The troll's club"));
	});

	it('tells a troll deed that changed no room: sparing after a paid, mended bridge (#340)', () => {
		registerStrings(STRINGS);
		const spared = { ...emptyDeeds(), guardian: 'spared' as const };
		const deeds = { 'ruined-bridge': spared, 'bridge-foot': spared };
		const text = heirNote(GAME_ROOMS, null, [{ roomId: 'chapel', stateId: 'scorched', reason: 'time' }], [], [], 3, deeds);
		expect(text).toContain('I fought the troll and spared it. Its bridge is still mended.');
		expect(text.match(/spared/g)).toHaveLength(1);
		// When the bridge did change, its own line tells the deed, so no second line.
		const mended = heirNote(GAME_ROOMS, null, [{ roomId: 'ruined-bridge', stateId: 'mended', reason: 'spared' }], [], [], 1, deeds);
		expect(mended.match(/spared/g)).toHaveLength(1);
		expect(mended).not.toContain('still mended');
	});

	it('tells a seal the heir broke, after their changes and before the river\'s turn (#517)', () => {
		registerStrings(STRINGS);
		const turn = [{ roomId: 'well-yard', stateId: 'flooded', reason: 'time' as const }];
		const text = heirNote(GAME_ROOMS, null, [{ roomId: 'chapel', stateId: 'scorched', reason: 'time' }], turn, [], 3, {}, {}, ['river-seal']);
		const seal = text.indexOf('I broke the river seal.');
		expect(seal).toBeGreaterThan(text.indexOf('chapel'));
		expect(seal).toBeLessThan(text.indexOf('well'));
		expect(text.endsWith('The gauntlets are yours now.')).toBe(true);
		expect(heirNote(GAME_ROOMS, null, [], [], [], 3, {}, {}, ['seal-stone'])).toMatch(/^I broke the forest seal\./);
		// A seal with no line says nothing rather than a bare key.
		expect(heirNote(GAME_ROOMS, null, [], [], [], 3, {}, {}, ['no-such-seal'])).toBe('The gauntlets are yours now.');
	});

	it('counts only the seals broken in this generation (#517)', () => {
		const seal = (generation: number) => ({ broken: true, generation, heirName: 'Jory', outcome: 'spared' as const });
		const seals = { 'seal-stone': seal(2), 'river-seal': seal(4) };
		expect(sealsBrokenBy({ seals, generation: 4 })).toEqual(['river-seal']);
		expect(sealsBrokenBy({ seals, generation: 3 })).toEqual([]);
	});

	describe('the Old Stag\'s deed, which changes no room of its own (#360)', () => {
		const glade = (guardian: 'spared' | 'slain') => ({ 'guardian-glade': { ...emptyDeeds(), guardian } });

		it.each([
			['spared', 'I fought the Old Stag in its glade and spared it.'],
			['slain', 'I felled the Old Stag in its glade. Its fawn keeps the glade now.'],
		] as const)('tells a %s stag when the glade did not change', (deed, line) => {
			registerStrings(STRINGS);
			expect(heirNote(GAME_ROOMS, null, [], [], [], 2, glade(deed))).toBe(`${line} The gauntlets are yours now.`);
		});

		it('tells the sparing first when the fight scorched the glade, since that change is not the deed\'s own', () => {
			registerStrings(STRINGS);
			// chooseChanges drops a guardian deed no state answers, so a fight in the glade gives `fought`, never `spared`.
			const text = heirNote(GAME_ROOMS, null, [{ roomId: 'guardian-glade', stateId: 'scorched', reason: 'fought' }], [], [], 2, glade('spared'));
			expect(text).toBe('I fought the Old Stag in its glade and spared it. Our fight in the glade set the west trees burning. The gauntlets are yours now.');
		});

		it.each([
			['spared', 'I fought the fawn in the glade and spared it.'],
			['slain', 'I felled the fawn in the glade. Another keeps the glade now.'],
		] as const)('names the fawn when a %s guardian was the fawn', (deed, line) => {
			registerStrings(STRINGS);
			expect(heirNote(GAME_ROOMS, null, [], [], [], 4, glade(deed), { 'guardian-glade': 'fawn' })).toBe(`${line} The gauntlets are yours now.`);
		});

		it('knows the fawn by the stag having been slain before this heir\'s own deed', () => {
			const memory = (slain: number) => ({ 'old-stag': { slain } });
			expect(guardianForms(GAME_ROOMS, glade('spared'), memory(0))).toEqual({});
			expect(guardianForms(GAME_ROOMS, glade('slain'), memory(1))).toEqual({});
			expect(guardianForms(GAME_ROOMS, glade('spared'), memory(1))).toEqual({ 'guardian-glade': 'fawn' });
			expect(guardianForms(GAME_ROOMS, glade('slain'), memory(2))).toEqual({ 'guardian-glade': 'fawn' });
			// The troll leaves no heir of its own.
			expect(guardianForms(GAME_ROOMS, { 'ruined-bridge': { ...emptyDeeds(), guardian: 'slain' } }, { troll: { slain: 1 } })).toEqual({});
		});
	});

	it('tells a one-room turn of the river with that room\'s own line, after the heir\'s own', () => {
		registerStrings({ ...STRINGS, 'room.well-yard': 'Well yard', 'note.change.willow-gate.high': 'The river came over the willow gate.' });
		const text = heirNote(ROOMS, 'well-yard', [{ roomId: 'well-yard', stateId: 'flooded', reason: 'died' }], [{ roomId: 'willow-gate', stateId: 'high', reason: 'flood' }]);
		expect(text).toBe('I fell in the well yard. The well burst over the place I fell. The yard is under water. The river came over the willow gate. The gauntlets are yours now.');
	});

	/** Sentences in a note: every line ends each sentence with a full stop or a question mark (lint). */
	const sentences = (text: string): number => text.match(/[.?](?= |$)/g)!.length;
	/** The river's names and their prepositions, as world/ registers them. */
	const registerRiver = (): void => {
		registerStrings({ ...STRINGS, ...RIVER_NAMES });
		registerPrepositions(NAME_PREPOSITIONS);
	};
	const flood = (roomId: string) => ({ roomId, stateId: 'flooded', reason: 'flood' as const });
	const FLOOD_TURN = ['willow-gate', 'reed-shallows', 'ferry-landing', 'stepping-stones', 'weir'].map(flood);

	it('tells a five-room flood in one sentence, after a troll deed told whole (#359)', () => {
		registerRiver();
		const text = heirNote(
			GAME_ROOMS,
			'toll-house',
			[
				{ roomId: 'ruined-bridge', stateId: 'mended', reason: 'spared' },
				{ roomId: 'bridge-foot', stateId: 'garden', reason: 'spared' },
				{ roomId: 'well-yard', stateId: 'flooded', reason: 'time' },
			],
			FLOOD_TURN,
		);
		expect(text).toBe(
			'I fell at the toll house. I spared the troll, and it mended its bridge. Not a plank is missing now. The troll keeps a garden at the bridge foot now. The well has flooded the yard. '
			+ 'The river has flooded at the willow gate and 4 other places. The gauntlets are yours now.',
		);
		// Seven for this deed set, not a cap: the heir's own lines set the length, and the river adds one (the test below).
		expect(sentences(text)).toBe(7);
	});

	it.each([
		[2, 'The river has flooded at the willow gate and one other place.'],
		[3, 'The river has flooded at the willow gate and 2 other places.'],
	])('counts the rest of a %i-room flood', (n, line) => {
		registerRiver();
		expect(heirNote(GAME_ROOMS, null, [], FLOOD_TURN.slice(0, n))).toBe(`${line} The gauntlets are yours now.`);
	});

	it('tells a silt turn as silt, by the rooms\' silted tells', () => {
		registerRiver();
		const silt = ['reed-shallows', 'stepping-stones', 'old-ford'].map((roomId) => ({ roomId, stateId: 'silted', reason: 'flood' as const }));
		expect(heirNote(GAME_ROOMS, null, [], silt)).toBe('The river has fallen back in the reed shallows and 2 other places. The gauntlets are yours now.');
		expect(heirNote(GAME_ROOMS, null, [], silt.slice(1))).toBe('The river has fallen back on the stepping stones and one other place. The gauntlets are yours now.');
	});

	it('names a room the family has seen, when the turn moved one', () => {
		registerRiver();
		const told = tellTurn(FLOOD_TURN, { 'stepping-stones': record('base'), weir: { ...record('base'), visited: false } });
		expect(told.named).toBe(true);
		expect(told.changes.map((c) => c.roomId)).toEqual(['stepping-stones', 'willow-gate', 'reed-shallows', 'ferry-landing', 'weir']);
		expect(heirNote(GAME_ROOMS, null, [], told)).toBe('The river has flooded on the stepping stones and 4 other places. The gauntlets are yours now.');
	});

	it('names no room when the family has seen none the turn moved, however many it moved (#212)', () => {
		registerRiver();
		const unseen = { 'mill-race': record('base'), weir: { ...record('base'), visited: false } };
		for (const n of [1, 2, 5]) {
			const told = tellTurn(FLOOD_TURN.slice(0, n), unseen);
			expect(told.named).toBe(false);
			expect(heirNote(GAME_ROOMS, null, [], told)).toBe('The river has flooded somewhere the family has not been yet. The gauntlets are yours now.');
		}
		const silt = tellTurn([{ roomId: 'old-ford', stateId: 'silted', reason: 'flood' }, { roomId: 'reed-shallows', stateId: 'silted', reason: 'flood' }], unseen);
		expect(heirNote(GAME_ROOMS, null, [], silt)).toBe('The river has fallen back somewhere the family has not been yet. The gauntlets are yours now.');
	});

	it('keeps a flood year\'s note to the heir\'s own lines plus one for the river, whatever the turn\'s size', () => {
		registerRiver();
		const own = [{ roomId: 'ruined-bridge', stateId: 'fallen', reason: 'slain' as const }, { roomId: 'bridge-foot', stateId: 'cairn', reason: 'slain' as const }];
		const quiet = sentences(heirNote(GAME_ROOMS, 'weir', own));
		for (let n = 2; n <= FLOOD_TURN.length; n++) expect(sentences(heirNote(GAME_ROOMS, 'weir', own, FLOOD_TURN.slice(0, n)))).toBe(quiet + 1);
	});
});

/** A forest-like room: base, two states with deeds, the second chained from the first when `chain` is set. */
const forestRoom = (id: string, chain: boolean): RoomDef => ({
	...room(id),
	area: 'forest',
	states: {
		base: state('base', false),
		scorched: state('scorched', true, { deeds: ['fought', 'died'] }),
		overgrown: state('overgrown', true, { deeds: ['visited', 'time'], ...(chain ? { from: ['scorched'] } : {}) }),
		cleared: state('cleared', true, { deeds: ['smashed'], from: ['overgrown'] }),
	},
});

const CHAINED: Record<string, RoomDef> = { glade: forestRoom('glade', true), hollow: forestRoom('hollow', false), ...ROOMS };

describe('chooseChanges with from-chains', () => {
	it('moves a changed room on to a state that follows its current one, never back', () => {
		for (let seed = 1; seed < 30; seed++) {
			const changes = chooseChanges({
				rooms: CHAINED,
				records: { glade: record('scorched') },
				deeds: { glade: deeds({ died: true }) },
				generation: 3,
				rng: new Rng(seed),
			});
			expect(changes[0]).toEqual({ roomId: 'glade', from: 'scorched', stateId: 'overgrown', reason: 'died' });
		}
	});

	it('leaves a room alone once its chain ends', () => {
		const changes = chooseChanges({
			rooms: CHAINED,
			records: { glade: record('cleared', 4), 'well-yard': record('flooded') },
			deeds: { glade: deeds({ died: true }), 'well-yard': deeds({ died: true }) },
			generation: 5,
			rng: new Rng(2),
		});
		expect(changes.map((c) => c.roomId)).not.toContain('glade');
		expect(changes.map((c) => c.roomId)).not.toContain('well-yard');
	});

	it('picks the state whose deeds match what the heir did there', () => {
		const pick = (d: Partial<RoomDeeds>, seed: number) =>
			chooseChanges({ rooms: { hollow: CHAINED.hollow! }, records: {}, deeds: { hollow: deeds(d) }, generation: 2, rng: new Rng(seed) })[0]?.stateId;
		for (let seed = 1; seed < 20; seed++) {
			expect(pick({ fought: 2 }, seed)).toBe('scorched');
			expect(pick({ died: true }, seed)).toBe('scorched');
			expect(pick({ visited: true }, seed)).toBe('overgrown');
			expect(pick({}, seed)).toBe('overgrown');
			// Smashing has no matching state from base, so the next deed decides.
			expect(pick({ smashed: 4, fought: 1 }, seed)).toBe('scorched');
		}
	});

	it('falls back to any successor, by seed, when no state matches', () => {
		const plain: RoomDef = { ...room('yard'), states: { base: state('base', false), a: state('a'), b: state('b') } };
		const seen = new Set<string>();
		for (let seed = 1; seed < 40; seed++) {
			seen.add(chooseChanges({ rooms: { yard: plain }, records: {}, deeds: { yard: deeds({ died: true }) }, generation: 2, rng: new Rng(seed) })[0]!.stateId);
		}
		expect([...seen].sort()).toEqual(['a', 'b']);
	});

	it('reads a few brambles as less than one pot', () => {
		expect(reasonFor(deeds({ brambles: BRAMBLES_PER_SMASH - 1, visited: true }))).toBe('visited');
		expect(reasonFor(deeds({ brambles: BRAMBLES_PER_SMASH }))).toBe('smashed');
		expect(deedScore(deeds({ brambles: BRAMBLES_PER_SMASH * 2 }))).toBe(deedScore(deeds({ smashed: 2 })));
	});

	it('reads heavy Ember use as a fight', () => {
		expect(reasonFor(deeds({ burned: EMBER_PER_FIGHT - 1, visited: true }))).toBe('visited');
		expect(reasonFor(deeds({ burned: EMBER_PER_FIGHT, visited: true }))).toBe('fought');
	});
});

/**
 * Play `generations` handoffs: each heir visits a few rooms, fights or smashes
 * in some and dies in one, all from the seed. Returns the changes per generation.
 */
function simulate(rooms: Record<string, RoomDef>, seed: number, generations: number): Record<number, ReturnType<typeof chooseChanges>> {
	const records: Record<string, RoomRecord> = {};
	const out: Record<number, ReturnType<typeof chooseChanges>> = {};
	const ids = Object.keys(rooms);
	const deedRng = new Rng(seed).fork('deeds');
	const kinds: ChangeReason[] = ['smashed', 'fought', 'visited'];
	for (let generation = 2; generation <= generations; generation++) {
		const runDeeds: Record<string, RoomDeeds> = {};
		for (const id of deedRng.shuffle(ids).slice(0, 6)) {
			const kind = deedRng.pick(kinds);
			runDeeds[id] = deeds({ visited: true, smashed: kind === 'smashed' ? 2 : 0, fought: kind === 'fought' ? 1 : 0 });
		}
		const deathRoom = deedRng.pick(Object.keys(runDeeds));
		runDeeds[deathRoom]!.died = true;
		const changes = chooseChanges({ rooms, records, deeds: runDeeds, generation, rng: new Rng(seed).fork(`generation:${generation}`) });
		for (const c of changes) records[c.roomId] = record(c.stateId, generation);
		out[generation] = changes;
	}
	return out;
}

describe('a long kingdom', () => {
	// The M2 slice's shape: 15 forest rooms with two states each (some chained), plus the three village rooms.
	const SLICE: Record<string, RoomDef> = {
		...ROOMS,
		...Object.fromEntries(Array.from({ length: 15 }, (_, i) => forestRoom(`forest-${i}`, i % 2 === 0)).map((r) => {
			const { cleared: _drop, ...states } = r.states;
			return [r.id, { ...r, states: states as RoomDef['states'] }];
		})),
	};

	it('still has changes to make in generation 8 of a 10-generation simulation', () => {
		for (let seed = 1; seed <= 25; seed++) {
			const changes = simulate(SLICE, seed, 10);
			for (let generation = 2; generation <= 8; generation++) expect(changes[generation]!.length, `seed ${seed}, generation ${generation}`).toBeGreaterThanOrEqual(MIN_CHANGES);
		}
	});

	it('changes the death room first whenever it can still change, and never rerolls', () => {
		const records: Record<string, RoomRecord> = {};
		for (let generation = 2; generation <= 10; generation++) {
			const deathRoom = `forest-${generation % 15}`;
			const room = SLICE[deathRoom]!;
			const canChange = Object.entries(room.states).some(([id, s]) => id !== 'base' && (s.from ?? ['base']).includes(records[deathRoom]?.stateId ?? 'base'));
			const changes = chooseChanges({ rooms: SLICE, records, deeds: { [deathRoom]: deeds({ died: true }) }, generation, rng: new Rng(7).fork(`generation:${generation}`) });
			if (canChange) expect(changes[0]?.roomId).toBe(deathRoom);
			for (const c of changes) {
				expect(c.from).toBe(records[c.roomId]?.stateId ?? 'base');
				expect(SLICE[c.roomId]!.states[c.stateId]!.from ?? ['base']).toContain(c.from);
				records[c.roomId] = record(c.stateId, generation);
			}
		}
	});

	it('is deterministic per seed', () => {
		expect(simulate(SLICE, 11, 10)).toEqual(simulate(SLICE, 11, 10));
		expect(simulate(SLICE, 11, 10)).not.toEqual(simulate(SLICE, 12, 10));
	});

	it('never chains a game room back into a state it already left', () => {
		for (const room of Object.values(GAME_ROOMS)) {
			const next = (id: string) => Object.entries(room.states).filter(([s, def]) => s !== 'base' && s !== id && (def.from ?? ['base']).includes(id)).map(([s]) => s);
			const walk = (id: string, path: string[]): void => {
				for (const s of next(id)) {
					expect(path, `${room.id}: ${[...path, s].join(' -> ')}`).not.toContain(s);
					walk(s, [...path, s]);
				}
			};
			walk('base', ['base']);
		}
	});

	// The real kingdom must last the slice and beyond, with every forest room authored.
	it('the game\'s own rooms last until generation 8', () => {
		expect(Object.values(GAME_ROOMS).filter((r) => r.area === 'forest' && Object.keys(r.states).length >= 3)).toHaveLength(15);
		for (let seed = 1; seed <= 10; seed++) {
			const changes = simulate(GAME_ROOMS, seed, 10);
			for (let generation = 2; generation <= 8; generation++) expect(changes[generation]!.length, `seed ${seed}, generation ${generation}`).toBeGreaterThanOrEqual(MIN_CHANGES);
		}
	});
});

describe('ageFor', () => {
	it('runs young, adult, old down the line, then round again', () => {
		expect([1, 2, 3, 4, 5, 6].map(ageFor)).toEqual(['young', 'adult', 'old', 'young', 'adult', 'old']);
		expect(ageFor(0)).toBe('young');
	});
});

describe('guardian deeds', () => {
	/** A bridge whose states only the troll's outcome reaches, as W2-03 authors it. */
	const bridge = (): RoomDef => ({
		...room('ruined-bridge'),
		area: 'river',
		states: {
			base: state('broken', false),
			mended: state('mended', true, { deeds: ['spared', 'paid'] }),
			fallen: state('fallen', true, { deeds: ['slain'], from: ['base', 'mended'] }),
		},
	});
	const rooms = { ...ROOMS, 'ruined-bridge': bridge() };

	it('scores a guardian outcome above a death, so the bridge always answers the troll', () => {
		expect(deedScore(deeds({ guardian: 'spared' }))).toBeGreaterThan(deedScore(deeds({ died: true, smashed: 9, fought: 9 })));
		for (let seed = 1; seed < 30; seed++) {
			for (const [outcome, to] of [['spared', 'mended'], ['paid', 'mended'], ['slain', 'fallen']] as const) {
				const changes = chooseChanges({
					rooms,
					records: {},
					deeds: { 'ruined-bridge': deeds({ guardian: outcome, visited: true }), 'well-yard': deeds({ died: true }), chapel: deeds({ fought: 3 }) },
					generation: 2,
					rng: new Rng(seed),
				});
				expect(changes[0]).toEqual({ roomId: 'ruined-bridge', from: 'base', stateId: to, reason: outcome });
				expect(changes[1]).toMatchObject({ roomId: 'well-yard', reason: 'died' });
			}
		}
	});

	it('never moves the bridge by chance, however often the heir walks it or dies on it', () => {
		for (let seed = 1; seed < 40; seed++) {
			const changes = chooseChanges({ rooms: { 'ruined-bridge': bridge(), chapel: ROOMS.chapel! }, records: {}, deeds: { 'ruined-bridge': deeds({ died: true, fought: 2, visited: true }) }, generation: 2, rng: new Rng(seed) });
			expect(changes.map((c) => c.roomId)).not.toContain('ruined-bridge');
		}
	});

	it('moves a mended bridge on to fallen when a later heir slays the troll, and leaves it when they pay again', () => {
		const records = { 'ruined-bridge': record('mended') };
		const slain = chooseChanges({ rooms, records, deeds: { 'ruined-bridge': deeds({ guardian: 'slain' }) }, generation: 4, rng: new Rng(1) });
		expect(slain[0]).toEqual({ roomId: 'ruined-bridge', from: 'mended', stateId: 'fallen', reason: 'slain' });
		const paid = chooseChanges({ rooms, records, deeds: { 'ruined-bridge': deeds({ guardian: 'paid' }) }, generation: 4, rng: new Rng(1) });
		expect(paid.map((c) => c.roomId)).not.toContain('ruined-bridge');
	});

	it('ignores an outcome in a room with no state that answers it, as in the stag\'s forest', () => {
		const glade = forestRoom('glade', true);
		for (let seed = 1; seed < 20; seed++) {
			const changes = chooseChanges({ rooms: { glade, ...ROOMS }, records: {}, deeds: { glade: deeds({ guardian: 'spared', visited: true }), 'well-yard': deeds({ died: true }) }, generation: 2, rng: new Rng(seed) });
			expect(changes[0]).toMatchObject({ roomId: 'well-yard', reason: 'died' });
			const inGlade = changes.find((c) => c.roomId === 'glade');
			if (inGlade) expect(inGlade.reason).toBe('visited');
		}
	});

	it('maps outcomes to deeds, and passing leaves none', () => {
		expect(['spared', 'slain', 'paid', 'passed'].map((o) => guardianDeed(o as GuardianOutcome))).toEqual(['spared', 'slain', 'paid', null]);
		expect(GUARDIAN_ROOMS.troll).toEqual(['bridge-foot']);
	});

	it('reserves states listing only event deeds', () => {
		expect(reservedState(state('mended', true, { deeds: ['spared', 'paid'] }))).toBe(true);
		expect(reservedState(state('high water', true, { deeds: ['flood'] }))).toBe(true);
		expect(reservedState(state('reeds', true, { deeds: ['flood', 'time'] }))).toBe(false);
		expect(reservedState(state('plain'))).toBe(false);
	});
});

describe('changes across two regions', () => {
	const area = (r: RoomDef, a: RoomDef['area']): RoomDef => ({ ...r, area: a });
	const TWO: Record<string, RoomDef> = Object.fromEntries(
		[
			area(room('f1', 'x'), 'forest'),
			area(room('f2', 'x'), 'forest'),
			area(room('f3', 'x'), 'forest'),
			area(room('r1', 'x'), 'river'),
			area(room('r2', 'x'), 'river'),
			area(room('r3', 'x'), 'river'),
			area(room('v1', 'x'), 'village'),
		].map((r) => [r.id, r]),
	);

	it('fills the quiet changes from rooms the heir passed through in the area they died in', () => {
		for (let seed = 1; seed < 40; seed++) {
			const changes = chooseChanges({
				rooms: TWO,
				records: {},
				deeds: { f1: deeds({ visited: true }), f2: deeds({ visited: true }), r1: deeds({ visited: true }), r2: deeds({ visited: true }), r3: deeds({ died: true, visited: true }) },
				generation: 2,
				rng: new Rng(seed),
			});
			expect(changes.map((c) => c.roomId).sort()).toEqual(['r1', 'r2', 'r3']);
		}
	});

	it('keeps changing forest rooms the heir fought through on the way to the river', () => {
		for (let seed = 1; seed < 40; seed++) {
			const changes = chooseChanges({
				rooms: TWO,
				records: {},
				deeds: { f1: deeds({ visited: true, fought: 2 }), r1: deeds({ visited: true }), r2: deeds({ visited: true }), r3: deeds({ died: true, visited: true }) },
				generation: 2,
				rng: new Rng(seed),
			});
			expect(changes.map((c) => c.roomId)).toEqual(['r3', 'f1', expect.stringMatching(/^r[12]$/)]);
		}
	});

	it('fills an idle heir\'s changes from rooms the family has entered before', () => {
		const records = { v1: { ...record('base', 0), visited: true }, f3: { ...record('base', 0), visited: true } };
		for (let seed = 1; seed < 40; seed++) {
			const changes = chooseChanges({ rooms: TWO, records, deeds: {}, generation: 2, rng: new Rng(seed) });
			expect(changes.map((c) => c.roomId).sort()).toEqual(['f3', 'v1']);
		}
	});
});

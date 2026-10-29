import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { registerStrings } from '@core/strings';
import type { RoomRecord } from '@core/kingdom';
import type { ChangeReason } from '@core/types';
import { ROOMS as GAME_ROOMS, type RoomDef, type RoomStateDef } from '../world/rooms';
import { STRINGS, heirNote } from './notes';
import { BRAMBLES_PER_SMASH, EMBER_PER_FIGHT, MIN_CHANGES, ageFor, chooseChanges, deedScore, emptyDeeds, heirNameFor, reasonFor, type RoomDeeds } from './rules';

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

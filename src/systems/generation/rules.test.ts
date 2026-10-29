import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { registerStrings } from '@core/strings';
import type { RoomDef, RoomStateDef } from '../world/rooms';
import { STRINGS, heirNote } from './notes';
import { ageFor, chooseChanges, emptyDeeds, heirNameFor, type RoomDeeds } from './rules';

const state = (label: string, tell = true): RoomStateDef => ({
	label,
	...(tell ? { tell: { kind: 'flooded' as const, label: 'tell.flooded' } } : {}),
	blocks: [],
	props: [],
	spawns: [],
});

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
			expect(changes[0]).toEqual({ roomId: 'well-yard', stateId: 'flooded', reason: 'died' });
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
		const records = { 'well-yard': { stateId: 'flooded', changedInGeneration: 2, visited: true, cleared: [], scuffs: [] } };
		const changes = chooseChanges({ rooms: ROOMS, records, deeds: { 'well-yard': deeds({ died: true }) }, generation: 3, rng: new Rng(1) });
		expect(changes.map((c) => c.roomId)).not.toContain('well-yard');
		expect(changes).toHaveLength(2);
	});

	it('is deterministic for the same seed and deeds', () => {
		const run = () => chooseChanges({ rooms: ROOMS, records: {}, deeds: {}, generation: 2, rng: new Rng(42) });
		expect(run()).toEqual(run());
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

describe('ageFor', () => {
	it('runs young, adult, old down the line, then round again', () => {
		expect([1, 2, 3, 4, 5, 6].map(ageFor)).toEqual(['young', 'adult', 'old', 'young', 'adult', 'old']);
		expect(ageFor(0)).toBe('young');
	});
});

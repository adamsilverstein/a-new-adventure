import { describe, expect, it } from 'vitest';
import { EventBus } from './bus';
import { KingdomStore } from './kingdom';
import { MemoryStorage } from './storage';

describe('KingdomStore', () => {
	it('starts fresh, saves, and reloads one save per kingdom', () => {
		const storage = new MemoryStorage();
		const bus = new EventBus();
		const a = new KingdomStore(storage, bus, 'a', 7);
		expect(a.get().generation).toBe(1);
		a.update((s) => {
			s.generation = 3;
			s.bank = 40;
		});
		a.room('cellar').stateId = 'flooded';
		a.slice('telemetry', () => ({ runs: [] as number[] })).runs.push(1);
		a.save();

		const reloaded = new KingdomStore(storage, bus, 'a', 7);
		expect(reloaded.get().generation).toBe(3);
		expect(reloaded.get().rooms.cellar?.stateId).toBe('flooded');
		expect(reloaded.slice('telemetry', () => ({ runs: [] as number[] })).runs).toEqual([1]);

		const other = new KingdomStore(storage, bus, 'b', 7);
		expect(other.get().generation).toBe(1);
	});

	it('is JSON round-trippable and resets', () => {
		const store = new KingdomStore(new MemoryStorage(), new EventBus(), 'k', 1);
		store.update((s) => s.relics.push({ id: 'r1', roomId: 'village', position: { x: 1, y: 0, z: 2 }, coins: 9, generation: 1, heirName: 'Aldric' }));
		expect(JSON.parse(JSON.stringify(store.toJSON()))).toEqual(store.toJSON());
		store.reset();
		expect(store.get().relics).toEqual([]);
	});

	it('ignores a corrupt save', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:x', '{not json');
		expect(new KingdomStore(storage, new EventBus(), 'x', 1).get().generation).toBe(1);
	});

	it('fills fields missing from an older save and survives a failing write', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:old', JSON.stringify({ version: 1, kingdomId: 'old', seed: 3, generation: 4 }));
		const store = new KingdomStore(storage, new EventBus(), 'old', 3);
		expect(store.get().generation).toBe(4);
		expect(store.room('village').stateId).toBe('base');
		expect(store.slice('x', () => 1)).toBe(1);
		storage.setItem = () => {
			throw new Error('QuotaExceededError');
		};
		expect(() => store.save()).not.toThrow();
	});

	it('loads an M1 save as is and adds the M2 fields with defaults', () => {
		// A real M1 save shape: every field M1 wrote, none of M2's.
		const m1 = {
			version: 1,
			kingdomId: 'm1',
			seed: 42,
			generation: 3,
			heir: { name: 'Bren', generation: 3 },
			rooms: { 'pot-corridor': { stateId: 'collapsed', changedInGeneration: 2, visited: true, cleared: ['pot-1'], scuffs: [{ x: 1, z: 2, r: 0.4, kind: 'scorch', generation: 2 }] } },
			bank: 120,
			inheritedChest: { itemId: 'founders-gauntlets', note: { text: 'Hit harder.', author: 'Aldric' }, opened: false },
			relics: [{ id: 'r1', roomId: 'dash-gap', position: { x: 0, y: 0, z: 1 }, coins: 30, generation: 2, heirName: 'Aldric' }],
			items: ['founders-gauntlets'],
			history: [{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'dash-gap', coinsBanked: 0, coinsLost: 30 }],
			systems: { generation: { pending: null } },
		};
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:m1', JSON.stringify(m1));
		const save = new KingdomStore(storage, new EventBus(), 'm1', 1).get();
		expect(save).toMatchObject(m1);
		expect(save.heir.look).toBeUndefined();
		// The gauntlets were granted before finds existed: magic/ backfills one find per owned item without one, a stack of 1.
		expect(save.items).toEqual(['founders-gauntlets']);
		expect(save.finds).toEqual([]);
		expect(save).toMatchObject({ finds: [], stashes: [], guardians: {}, seals: {} });
	});

	it('loads an M2 save as is and adds the M3a fields with defaults', () => {
		// The shape the M2 build on itch writes: guardians and seals, no waystones, river turns or tolls.
		const m2 = {
			version: 1,
			kingdomId: 'm2',
			seed: 9,
			generation: 4,
			heir: { name: 'Osric', generation: 4, look: { seed: 4, age: 'adult', params: {} } },
			rooms: { 'bramble-path': { stateId: 'scorched', changedInGeneration: 3, visited: true, cleared: [], scuffs: [] } },
			bank: 40,
			inheritedChest: { itemId: null, note: null, opened: true },
			relics: [],
			items: ['ember'],
			finds: [{ itemId: 'ember', generation: 2, heirName: 'Bren', roomId: 'ember-hollow', source: 'chest' }],
			stashes: [],
			guardians: { 'old-stag': { met: [3], fought: 1, spared: 1, slain: 0, lastOutcome: 'spared', disposition: 'friendly' } },
			seals: { 'seal-stone': { broken: true, generation: 3, heirName: 'Jory', outcome: 'spared' } },
			history: [],
			systems: {},
		};
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:m2', JSON.stringify(m2));
		const save = new KingdomStore(storage, new EventBus(), 'm2', 1).get();
		expect(save).toMatchObject({ ...m2, guardians: { 'old-stag': { ...m2.guardians['old-stag'], paid: 0, gifted: false } } });
		expect(save.waystones).toEqual({});
		expect(save.regionEvents).toEqual([]);
	});
});

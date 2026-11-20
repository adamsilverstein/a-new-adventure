import { describe, expect, it } from 'vitest';
import { EventBus } from './bus';
import type { GameEvents } from './events';
import { KingdomStore, watchForNewerSave } from './kingdom';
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

/** #406: each tab holds the whole save, so an old tab must not write over what a newer one stored. */
describe('two tabs on one kingdom', () => {
	const KEY = 'ana:kingdom:k';
	const stored = (storage: MemoryStorage) => JSON.parse(storage.getItem(KEY)!) as { bank: number; generation: number; seed: number; rev?: number };

	/** Tab A and tab B, both loaded from the same stored save. */
	function twoTabs() {
		const storage = new MemoryStorage();
		new KingdomStore(storage, new EventBus(), 'k', 7).save();
		const busA = new EventBus<GameEvents>();
		const a = new KingdomStore(storage, busA, 'k', 7);
		const b = new KingdomStore(storage, new EventBus(), 'k', 7);
		const savedByA: unknown[] = [];
		const staleInA: unknown[] = [];
		busA.on('kingdom:saved', (p) => savedByA.push(p));
		busA.on('kingdom:stale', (p) => staleInA.push(p));
		return { storage, a, b, savedByA, staleInA };
	}

	/** Tab B banks 12 and hands over to generation 2. */
	function advance(b: KingdomStore): void {
		b.update((s) => {
			s.bank = 12;
			s.generation = 2;
		});
		b.save();
	}

	it('keeps the newer save when the old tab saves on its way out', () => {
		const { storage, a, b, savedByA } = twoTabs();
		advance(b);
		expect(a.isStale()).toBe(true);
		// loot/'s hide save while tab A carries a pouch.
		a.slice('loot', () => ({ carried: 5 }));
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 12, generation: 2 });
		expect(savedByA).toEqual([]);
	});

	it('keeps refusing however often the old tab saves, and lets the newer tab carry on', () => {
		const { storage, a, b } = twoTabs();
		advance(b);
		a.update((s) => (s.bank = 3));
		a.save();
		a.save();
		b.update((s) => (s.bank = 20));
		b.save();
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 20, generation: 2 });
		expect(b.isStale()).toBe(false);
	});

	it('lets one tab save again and again, and a reload of it too', () => {
		const storage = new MemoryStorage();
		const first = new KingdomStore(storage, new EventBus(), 'k', 7);
		for (const bank of [1, 2, 3]) {
			first.update((s) => (s.bank = bank));
			first.save();
		}
		expect(stored(storage).bank).toBe(3);
		const reloaded = new KingdomStore(storage, new EventBus(), 'k', 7);
		reloaded.update((s) => (s.bank = 4));
		reloaded.save();
		expect(stored(storage).bank).toBe(4);
		// The page that was reloaded is gone, but if it were still here it would be the old tab.
		expect(first.isStale()).toBe(true);
	});

	it('guards a save from before the stamp, which loads as it is', () => {
		const storage = new MemoryStorage();
		storage.setItem(KEY, JSON.stringify({ version: 1, kingdomId: 'k', seed: 3, generation: 4, bank: 9 }));
		const a = new KingdomStore(storage, new EventBus(), 'k', 3);
		const b = new KingdomStore(storage, new EventBus(), 'k', 3);
		expect(a.get()).toMatchObject({ generation: 4, bank: 9 });
		expect(a.isStale()).toBe(false);
		b.update((s) => (s.bank = 30));
		b.save();
		a.save();
		expect(stored(storage)).toMatchObject({ generation: 4, bank: 30 });
	});

	it('reads a stamp that is not a count as no stamp', () => {
		for (const rev of ['abc', -4, 2.5, null, {}]) {
			const storage = new MemoryStorage();
			storage.setItem(KEY, JSON.stringify({ version: 1, kingdomId: 'k', seed: 3, generation: 4, bank: 9, rev }));
			const store = new KingdomStore(storage, new EventBus(), 'k', 3);
			expect(store.isStale()).toBe(false);
			store.update((s) => (s.bank = 10));
			store.save();
			expect(stored(storage)).toMatchObject({ bank: 10, rev: 1 });
		}
	});

	it('is not stale against a stored save it could not load', () => {
		const { storage, a } = twoTabs();
		storage.setItem(KEY, JSON.stringify({ version: 2, kingdomId: 'k', rev: 99 }));
		expect(a.isStale()).toBe(false);
		storage.setItem(KEY, '{not json');
		expect(a.isStale()).toBe(false);
		a.update((s) => (s.bank = 6));
		a.save();
		expect(stored(storage).bank).toBe(6);
	});

	it('stores a new kingdom at once, so an old tab cannot bring the erased one back', () => {
		const { storage, a, b } = twoTabs();
		advance(b);
		b.reset(777);
		expect(stored(storage)).toMatchObject({ bank: 0, generation: 1, seed: 777 });
		a.update((s) => (s.bank = 5));
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 0, generation: 1, seed: 777 });
		// The page reloads after Erase and plays on.
		const next = new KingdomStore(storage, new EventBus(), 'k', 1);
		expect(next.get().seed).toBe(777);
		next.update((s) => (s.bank = 2));
		next.save();
		expect(stored(storage).bank).toBe(2);
	});

	it('lets an old tab start a new kingdom, and then save it', () => {
		const { storage, a, b } = twoTabs();
		advance(b);
		a.reset(555);
		expect(stored(storage)).toMatchObject({ bank: 0, generation: 1, seed: 555 });
		expect(a.isStale()).toBe(false);
		a.update((s) => (s.bank = 1));
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 1, seed: 555 });
		// The tab that was newer is the old one now.
		b.save();
		expect(stored(storage)).toMatchObject({ bank: 1, generation: 1, seed: 555 });
	});
	it('says once that it is stale, at the first refused save', () => {
		const { a, b, staleInA } = twoTabs();
		a.save();
		expect(staleInA).toEqual([]);
		advance(b);
		expect(staleInA).toEqual([]);
		a.save();
		a.save();
		expect(a.checkStale()).toBe(true);
		expect(staleInA).toEqual([{ kingdomId: 'k' }]);
	});

	it('writes nothing when storage already holds this very save, so opening a tab leaves the others alone', () => {
		const { storage, a, b, savedByA, staleInA } = twoTabs();
		const before = storage.getItem(KEY);
		// A boot saves the kingdom it has just loaded.
		b.save();
		b.save();
		expect(storage.getItem(KEY)).toBe(before);
		expect(a.isStale()).toBe(false);
		a.save();
		// Systems still hear that the kingdom is safe in storage.
		expect(savedByA).toHaveLength(1);
		a.update((s) => (s.bank = 2));
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 2, rev: 2 });
		expect(staleInA).toEqual([]);
		expect(b.isStale()).toBe(true);
	});

	it('counts a stamped save it could not load as no save, and writes over it', () => {
		for (const broken of [{ guardians: null }, { guardians: { troll: null } }]) {
			const storage = new MemoryStorage();
			storage.setItem(KEY, JSON.stringify({ version: 1, kingdomId: 'k', seed: 3, generation: 4, bank: 9, rev: 5, ...broken }));
			const bus = new EventBus<GameEvents>();
			const stale: unknown[] = [];
			bus.on('kingdom:stale', (p) => stale.push(p));
			const store = new KingdomStore(storage, bus, 'k', 3);
			expect(store.get().generation).toBe(1);
			expect(store.isStale()).toBe(false);
			store.update((s) => (s.bank = 6));
			store.save();
			expect(stored(storage)).toMatchObject({ generation: 1, bank: 6 });
			expect(stale).toEqual([]);
		}
	});

	it('stamps a new kingdom past every stored save, however far the other tab has got', () => {
		const { storage, a, b } = twoTabs();
		for (const bank of [1, 2, 3, 4]) {
			b.update((s) => (s.bank = bank));
			b.save();
		}
		expect(stored(storage).rev).toBe(5);
		a.reset(555);
		expect(stored(storage)).toMatchObject({ seed: 555, rev: 6 });
		b.update((s) => (s.bank = 50));
		b.save();
		expect(stored(storage)).toMatchObject({ bank: 0, seed: 555, rev: 6 });
	});

	it('keeps its stamp when a write fails, so a save stored meanwhile still counts as newer', () => {
		const { storage, a, b } = twoTabs();
		const setItem = storage.setItem.bind(storage);
		storage.setItem = () => {
			throw new Error('QuotaExceededError');
		};
		a.update((s) => (s.bank = 3));
		a.save();
		storage.setItem = setItem;
		advance(b);
		expect(a.isStale()).toBe(true);
		a.save();
		expect(stored(storage)).toMatchObject({ bank: 12, generation: 2, rev: 2 });
	});

	it('says it is stale again after a reset, if another tab then saves past it', () => {
		const { a, b, staleInA } = twoTabs();
		advance(b);
		a.save();
		a.reset(555);
		b.reset(666);
		a.save();
		expect(staleInA).toHaveLength(2);
	});
});

describe('watchForNewerSave', () => {
	function tab() {
		const storage = new MemoryStorage();
		new KingdomStore(storage, new EventBus(), 'k', 7).save();
		const bus = new EventBus<GameEvents>();
		const kingdom = new KingdomStore(storage, bus, 'k', 7);
		const other = new KingdomStore(storage, new EventBus(), 'k', 7);
		const win = new EventTarget();
		const stale: unknown[] = [];
		bus.on('kingdom:stale', (p) => stale.push(p));
		const stop = watchForNewerSave(kingdom, win);
		const otherSaves = () => {
			other.update((s) => (s.bank += 1));
			other.save();
		};
		const storageEvent = (key: string | null) => win.dispatchEvent(Object.assign(new Event('storage'), { key }));
		return { win, stale, stop, otherSaves, storageEvent };
	}

	it('says nothing while this tab holds the newest save', () => {
		const t = tab();
		t.storageEvent('ana:kingdom:k');
		t.win.dispatchEvent(new Event('pageshow'));
		expect(t.stale).toEqual([]);
	});

	it('tells the tab as soon as another one stores a newer save, and only once', () => {
		const t = tab();
		t.otherSaves();
		t.storageEvent('ana:kingdom:k');
		expect(t.stale).toEqual([{ kingdomId: 'k' }]);
		t.otherSaves();
		t.storageEvent('ana:kingdom:k');
		t.win.dispatchEvent(new Event('pageshow'));
		expect(t.stale).toHaveLength(1);
	});

	it('only looks when its own kingdom is written', () => {
		const t = tab();
		t.otherSaves();
		t.storageEvent('ana:settings');
		t.storageEvent('ana:kingdom:other');
		t.storageEvent(null);
		expect(t.stale).toEqual([]);
		t.storageEvent('ana:kingdom:k');
		expect(t.stale).toHaveLength(1);
	});

	it('checks a page brought back from the back-forward cache, which heard no storage event', () => {
		const t = tab();
		t.otherSaves();
		t.win.dispatchEvent(new Event('pageshow'));
		expect(t.stale).toHaveLength(1);
	});

	it('stops listening when told', () => {
		const t = tab();
		t.stop();
		t.otherSaves();
		t.storageEvent('ana:kingdom:k');
		t.win.dispatchEvent(new Event('pageshow'));
		expect(t.stale).toEqual([]);
	});
});

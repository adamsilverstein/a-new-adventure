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
});

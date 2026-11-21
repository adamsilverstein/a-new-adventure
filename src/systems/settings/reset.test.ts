import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { describe, expect, it } from 'vitest';
import { KingdomReset, RESET_ARM_MS } from './reset';

/** Every field an M1 save wrote, none of M2's (same shape as core's kingdom.test.ts). */
const M1_SAVE = {
	version: 1,
	kingdomId: 'm1',
	seed: 42,
	generation: 3,
	heir: { name: 'Bren', generation: 3 },
	rooms: { 'pot-corridor': { stateId: 'collapsed', changedInGeneration: 2, visited: true, cleared: ['pot-1'], scuffs: [] } },
	bank: 120,
	inheritedChest: { itemId: 'founders-gauntlets', note: { text: 'Hit harder.', author: 'Aldric' }, opened: false },
	relics: [{ id: 'r1', roomId: 'dash-gap', position: { x: 0, y: 0, z: 1 }, coins: 30, generation: 2, heirName: 'Aldric' }],
	items: ['founders-gauntlets'],
	history: [{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'dash-gap', coinsBanked: 0, coinsLost: 30 }],
	systems: { generation: { pending: null } },
};
const KEY = 'ana:kingdom:m1';

function setup() {
	const storage = new MemoryStorage();
	const raw = JSON.stringify(M1_SAVE);
	storage.setItem(KEY, raw);
	const bus = new EventBus<GameEvents>();
	const resets: unknown[] = [];
	bus.on('kingdom:reset', (p) => resets.push(p));
	const kingdom = new KingdomStore(storage, bus, 'm1', 1);
	let clock = 1000;
	let restarts = 0;
	const flow = new KingdomReset(
		kingdom,
		() => restarts++,
		() => clock,
		() => 777,
	);
	return { storage, raw, kingdom, flow, resets, tick: (ms: number) => (clock += ms), restarts: () => restarts };
}

describe('KingdomReset', () => {
	it('leaves an M1 save untouched through ask and cancel', () => {
		const { storage, raw, kingdom, flow, resets, tick, restarts } = setup();
		flow.request();
		expect(flow.state).toBe('confirming');
		tick(RESET_ARM_MS * 4);
		flow.cancel();
		expect(flow.state).toBe('idle');
		expect(storage.getItem(KEY)).toBe(raw);
		expect(kingdom.get()).toMatchObject(M1_SAVE);
		expect(resets).toEqual([]);
		expect(restarts()).toBe(0);
	});

	it('refuses to confirm without asking first', () => {
		const { storage, raw, flow, restarts } = setup();
		expect(flow.confirm()).toBe(false);
		expect(storage.getItem(KEY)).toBe(raw);
		expect(restarts()).toBe(0);
	});

	it('ignores a confirm pressed straight after asking (a double click)', () => {
		const { storage, raw, flow, tick, restarts } = setup();
		flow.request();
		tick(RESET_ARM_MS - 1);
		expect(flow.confirm()).toBe(false);
		expect(flow.state).toBe('confirming');
		expect(storage.getItem(KEY)).toBe(raw);
		expect(restarts()).toBe(0);
	});

	it('wipes the save and restarts once confirmed', () => {
		const { storage, kingdom, flow, resets, tick, restarts } = setup();
		flow.request();
		tick(RESET_ARM_MS);
		expect(flow.confirm()).toBe(true);
		// The new kingdom is stored at once, so an old tab can't write the erased one back (#406).
		expect(JSON.parse(storage.getItem(KEY)!)).toMatchObject({ generation: 1, bank: 0, relics: [], history: [], seed: 777 });
		expect(resets).toEqual([{ kingdomId: 'm1' }]);
		expect(kingdom.get()).toMatchObject({ generation: 1, bank: 0, relics: [], items: [], history: [], rooms: {}, seed: 777 });
		expect(restarts()).toBe(1);
		// Once is enough: a second press does nothing.
		expect(flow.confirm()).toBe(false);
		expect(restarts()).toBe(1);
	});
});

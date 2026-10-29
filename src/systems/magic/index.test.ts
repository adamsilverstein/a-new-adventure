import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { t } from '@core/strings';
import { noMods } from '@core/types';
import { createMagicSystem } from '.';
import { SHRINE_POOL } from './rules';

const GAUNTLETS = 'founders-gauntlets';

function setup(storage = new MemoryStorage(), kingdomId = 'test') {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, kingdomId, 5);
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const debug = new Debug();
	const ctx = { bus, kingdom, debug } as unknown as GameContext;
	createMagicSystem().init(ctx);
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const start = (generation = kingdom.get().generation) => bus.emit('run:started', { runId: `run-${generation}`, generation, heirName: kingdom.get().heir.name });
	const grant = (itemId: string, source: GameEvents['item:granted']['source'] = 'chest') => bus.emit('item:granted', { itemId, source });
	const offer = () => (debug.snapshot().magic as { offer: string | null }).offer;
	return { bus, kingdom, log, of, start, grant, offer, storage };
}

describe('magic system', () => {
	it('announces neutral mods on run:started with no items', () => {
		const s = setup();
		s.start();
		expect(s.of('magic:changed')).toEqual([{ items: [], stacks: {}, mods: noMods() }]);
	});

	it('records a grant in items and finds, then announces the new stacks', () => {
		const s = setup();
		s.start();
		s.bus.emit('room:entered', { roomId: 'ember-hollow', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		s.grant('ember-charm');
		// The bus log keeps emit order (onAny sees nested emits first).
		expect(s.bus.log.slice(-3).map((e) => e.type)).toEqual(['item:granted', 'kingdom:saved', 'magic:changed']);
		expect(s.kingdom.get().items).toEqual(['ember-charm']);
		expect(s.kingdom.get().finds).toEqual([{ itemId: 'ember-charm', generation: 1, heirName: 'Aldric', roomId: 'ember-hollow', source: 'chest' }]);
		const changed = s.of('magic:changed').at(-1)!;
		expect(changed.stacks).toEqual({ 'ember-charm': 1 });
		expect(changed.mods.spell).toMatchObject({ id: 'ember', cooldownMs: 1200 });
	});

	it('keeps items distinct and counts copies from finds', () => {
		const s = setup();
		s.start();
		s.grant('lodestone', 'shrine');
		s.grant('lodestone', 'shrine');
		expect(s.kingdom.get().items).toEqual(['lodestone']);
		expect(s.kingdom.get().finds).toHaveLength(2);
		expect(s.of('magic:changed').at(-1)!.stacks).toEqual({ lodestone: 2 });
		expect(s.of('magic:changed').at(-1)!.mods.magnetRadius).toBeCloseTo(1.8);
	});

	it('counts the inherited gauntlets once however many heirs reopen the chest', () => {
		const s = setup();
		s.start();
		s.grant(GAUNTLETS, 'inherited-chest');
		s.kingdom.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Bren', generation: 2 };
		});
		s.start(2);
		s.grant(GAUNTLETS, 'inherited-chest');
		expect(s.kingdom.get().items).toEqual([GAUNTLETS]);
		expect(s.kingdom.get().finds).toHaveLength(1);
		expect(s.of('magic:changed').at(-1)).toMatchObject({ stacks: { [GAUNTLETS]: 1 }, mods: { smashRadius: 1.5, smashDamage: 1 } });
	});

	it('persists grants, so a reload announces the same stacks', () => {
		const s = setup();
		s.start();
		s.grant(GAUNTLETS, 'inherited-chest');
		const reloaded = setup(s.storage);
		reloaded.start();
		expect(reloaded.of('magic:changed')).toEqual([{ items: [GAUNTLETS], stacks: { [GAUNTLETS]: 1 }, mods: { ...noMods(), smashRadius: 1.5, smashDamage: 1 } }]);
	});

	it('backfills the M1 save fixture so the gauntlets stack 1', () => {
		// An M1 save: the gauntlets in items, from before finds existed.
		const m1 = {
			version: 1,
			kingdomId: 'm1',
			seed: 42,
			generation: 3,
			heir: { name: 'Bren', generation: 3 },
			rooms: {},
			bank: 120,
			inheritedChest: { itemId: GAUNTLETS, note: { text: 'Hit harder.', author: 'Aldric' }, opened: false },
			relics: [],
			items: [GAUNTLETS],
			history: [{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'dash-gap', coinsBanked: 0, coinsLost: 30 }],
			systems: { generation: { pending: null } },
		};
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:m1', JSON.stringify(m1));
		const s = setup(storage, 'm1');
		s.start();
		expect(s.kingdom.get().finds).toEqual([{ itemId: GAUNTLETS, generation: 1, heirName: 'Aldric', roomId: null, source: 'inherited-chest' }]);
		expect(s.of('magic:changed')[0]).toMatchObject({ items: [GAUNTLETS], stacks: { [GAUNTLETS]: 1 }, mods: { smashRadius: 1.5, smashDamage: 1 } });
		// The backfill is saved, and Bren reopening the chest adds no second copy.
		expect(JSON.parse(storage.getItem('ana:kingdom:m1')!).finds).toHaveLength(1);
		s.grant(GAUNTLETS, 'inherited-chest');
		expect(s.of('magic:changed').at(-1)!.stacks).toEqual({ [GAUNTLETS]: 1 });
	});

	it('fixes the shrine offer per generation, even after the family gains items', () => {
		const s = setup();
		s.start();
		const first = s.offer();
		expect(SHRINE_POOL).toContain(first);
		s.grant(first!, 'shrine');
		s.start();
		expect(s.offer()).toBe(first);
		expect(setup(s.storage).offer()).toBe(first);
	});

	it('gives the same family the same offer', () => {
		const a = setup(new MemoryStorage(), 'a');
		const b = setup(new MemoryStorage(), 'b');
		a.start();
		b.start();
		expect(a.offer()).toBe(b.offer());
	});

	it('registers a name for every item', () => {
		setup();
		for (const id of [GAUNTLETS, ...SHRINE_POOL, 'ancestor-blade']) expect(t(`item.${id}`)).not.toBe(`item.${id}`);
	});
});

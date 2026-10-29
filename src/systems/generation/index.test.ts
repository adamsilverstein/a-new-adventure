import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { lookFor } from '@art/index';
import { changeableRooms } from '../world/rooms';
import { HANDOFF_DELAY_S, createGenerationSystem } from '.';
import { HEIRLOOM } from './notes';
import type { RoomDeeds } from './rules';

const DT = 1 / 60;

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	const entities = new Entities();
	const run = newRunState();
	const time = { elapsed: 0 };
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	bus.on('run:started', ({ runId }) => Object.assign(run, newRunState(run.runsThisSession + 1), { runId }));
	const debug = new Debug();
	const ctx = { bus, kingdom, entities, run, time, debug, overlay: null } as unknown as GameContext;
	const system = createGenerationSystem();
	system.init(ctx);
	const step = (seconds: number) => {
		for (let i = 0; i < Math.ceil(seconds / DT); i++) {
			time.elapsed += DT;
			system.update?.(DT);
		}
	};
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const deeds = () => debug.snapshot().deeds as Record<string, RoomDeeds | undefined>;
	return { deeds, bus, kingdom, entities, run, log, step, of, storage, types: () => log.map((e) => e.type) };
}

const died = (roomId = 'village') => ({ position: { x: 0, y: 0.85, z: 0 }, roomId, sourceId: 'rusher-1' });

describe('generation lifecycle', () => {
	it('starts generation 1 on game:ready with the founder in the chest', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.types().filter((type) => type !== 'game:ready')).toEqual(['generation:started', 'run:started']);
		expect(s.of('run:started')[0]).toMatchObject({ generation: 1, heirName: 'Aldric' });
		expect(s.kingdom.get().inheritedChest).toMatchObject({ itemId: HEIRLOOM, opened: false });
	});

	it('gives each heir a look from the seed, aged by generation, and records it in the history', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const first = s.kingdom.get().heir.look!;
		expect(first).toEqual(lookFor(s.kingdom.get().seed, 1, 'young'));
		for (const age of ['adult', 'old'] as const) {
			s.bus.emit('player:died', died());
			s.step(HANDOFF_DELAY_S + 0.1);
			const { heir, generation, seed } = s.kingdom.get();
			expect(heir.look).toEqual(lookFor(seed, generation, age));
			s.bus.emit('run:continue', { generation });
		}
		const history = s.kingdom.get().history;
		expect(history.map((h) => h.look?.age)).toEqual(['young', 'adult']);
		expect(history[0]!.look).toEqual(first);
		expect(new Set(history.map((h) => JSON.stringify(h.look!.params))).size).toBe(2);
	});

	it('backfills a missing look on an M1 save without changing anything else', () => {
		const storage = new MemoryStorage();
		const first = setup(storage);
		first.bus.emit('game:ready', { seed: 5 });
		first.kingdom.update((k) => void delete k.heir.look);
		first.kingdom.save();
		const s = setup(storage);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.kingdom.get().heir).toEqual({ name: 'Aldric', generation: 1, look: lookFor(s.kingdom.get().seed, 1, 'young') });
	});

	it('opening the inherited chest grants the heirloom and shows the note, once', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const open = () => s.bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		open();
		open();
		expect(s.of('item:granted')).toEqual([{ itemId: HEIRLOOM, source: 'inherited-chest' }]);
		expect(s.of('note:shown')).toHaveLength(1);
		expect(s.kingdom.get().items).toEqual([HEIRLOOM]);
		expect(s.kingdom.get().inheritedChest.opened).toBe(true);
	});

	it('hands over to the next heir after the delay, with changed rooms and a note from the fallen', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('breakable:smashed', { id: 'pot-corridor:pot-row-1', kind: 'pot', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.run.pouch = 7;
		s.bus.emit('player:died', died('pot-corridor'));
		s.step(HANDOFF_DELAY_S - 0.1);
		expect(s.of('generation:started')).toHaveLength(1);
		expect(s.kingdom.get().history).toEqual([
			{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'pot-corridor', coinsBanked: 0, coinsLost: 7, look: s.kingdom.get().heir.look },
		]);

		s.step(0.2);
		const save = s.kingdom.get();
		expect(save.generation).toBe(2);
		expect(save.heir.name).not.toBe('Aldric');
		const lifecycle = () => s.types().filter((type) => type !== 'kingdom:saved');
		expect(lifecycle().slice(-2)).toEqual(['run:ended', 'generation:started']);

		// The next run waits for "Continue as <heir>"; a stale generation is ignored.
		s.step(5);
		s.bus.emit('run:continue', { generation: 1 });
		expect(lifecycle().at(-1)).toBe('run:continue');
		s.bus.emit('run:continue', { generation: 2 });
		expect(lifecycle().slice(-2)).toEqual(['run:started', 'run:continue']);
		expect(s.of('run:started').at(-1)).toMatchObject({ generation: 2, heirName: save.heir.name });
		s.bus.emit('run:continue', { generation: 2 });
		expect(s.of('run:started')).toHaveLength(2);
		const started = s.of('generation:started')[1]!;
		expect(started).toMatchObject({ generation: 2, heirName: save.heir.name });
		expect(started.changedRooms).toHaveLength(Math.min(2, changeableRooms().length));
		for (const id of started.changedRooms) {
			expect(save.rooms[id]).toMatchObject({ changedInGeneration: 2 });
			expect(save.rooms[id]!.stateId).not.toBe('base');
		}
		expect(save.inheritedChest).toMatchObject({ itemId: HEIRLOOM, opened: false, note: { author: 'Aldric' } });
		expect(save.inheritedChest.note!.text).toContain('I fell in');
	});

	it('keeps the heirloom in kingdom.items for every later generation, once', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const open = () => s.bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		open();
		for (const generation of [2, 3]) {
			s.bus.emit('player:died', died());
			s.step(HANDOFF_DELAY_S + 0.1);
			s.bus.emit('run:continue', { generation });
			expect(s.kingdom.get().generation).toBe(generation);
			expect(s.kingdom.get().items).toEqual([HEIRLOOM]);
		}
		// The generation after next skips the chest and still owns it; opening it later adds no duplicate.
		open();
		expect(s.kingdom.get().items).toEqual([HEIRLOOM]);

		const reloaded = setup(s.storage);
		expect(reloaded.kingdom.get().items).toEqual([HEIRLOOM]);
	});

	it('counts a broken cracked wall once', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const at = { x: 0, y: 0, z: 0 };
		s.bus.emit('breakable:smashed', { id: 'cracked-wall:cracked', kind: 'cracked-wall', roomId: 'cracked-wall', position: at, direction: at });
		s.bus.emit('wall:broken', { id: 'cracked', roomId: 'cracked-wall', position: at });
		s.bus.emit('player:died', died());
		expect(s.deeds()['cracked-wall']?.smashed).toBe(1);
	});

	it('ignores a second death during the handoff', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('player:died', died());
		s.bus.emit('player:died', died());
		s.step(HANDOFF_DELAY_S + 0.1);
		expect(s.kingdom.get().generation).toBe(2);
		expect(s.kingdom.get().history).toHaveLength(1);
	});

	it('a reload between death and handoff still lands on the decided heir', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.bus.emit('player:died', died());
		first.step(DT);
		const decided = (first.kingdom.get().systems.generation as { pending: { heirName: string } }).pending.heirName;

		const second = setup(first.storage);
		second.bus.emit('game:ready', { seed: 5 });
		expect(second.kingdom.get().generation).toBe(2);
		expect(second.kingdom.get().heir.name).toBe(decided);
		expect(second.kingdom.get().history).toHaveLength(1);
		expect(second.of('run:ended')).toEqual([{ runId: expect.stringMatching(/^g1-/), cause: 'died', durationMs: expect.any(Number) }]);
	});
});

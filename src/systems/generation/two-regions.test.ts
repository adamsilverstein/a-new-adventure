import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import type * as Rooms from '../world/rooms';
import { ROOMS } from '../world/rooms';
import { HANDOFF_DELAY_S, createGenerationSystem } from '.';
import { tellTurn, turnLines } from './notes';
import type { RoomChange } from './rules';

// The river's states land in wave 2; until then generation/ runs against stand-ins.
vi.mock('../world/rooms', async (importOriginal) => {
	const rooms = await importOriginal<typeof Rooms>();
	const { withRiverStandIns } = await import('./river-stand-ins');
	return { ...rooms, ROOMS: withRiverStandIns(rooms.ROOMS) };
});

const DT = 1 / 60;
const at = { x: 0, y: 0, z: 0 };

function setup(storage = new MemoryStorage(), title = false) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	const run = newRunState();
	const time = { elapsed: 0 };
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const debug = new Debug();
	const ctx = { bus, kingdom, entities: new Entities(), run, time, debug, overlay: null, options: { title } } as unknown as GameContext;
	const system = createGenerationSystem();
	system.init(ctx);
	const step = (seconds: number) => {
		for (let i = 0; i < Math.ceil(seconds / DT); i++) {
			time.elapsed += DT;
			system.update?.(DT);
		}
	};
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const enter = (roomId: string) => bus.emit('room:entered', { roomId, stateId: kingdom.room(roomId).stateId, fromRoomId: null, doorId: null, spawn: at });
	/** Die in `roomId` and hand over to the next heir. */
	const die = (roomId: string) => {
		bus.emit('player:died', { position: at, roomId, sourceId: 'rusher-1' });
		step(HANDOFF_DELAY_S + 0.1);
		bus.emit('run:continue', { generation: kingdom.get().generation });
	};
	return { bus, kingdom, log, debug, step, of, enter, die, storage, types: () => log.map((e) => e.type).filter((t) => t !== 'kingdom:saved') };
}

describe('guardian deeds in play', () => {
	it('mends the bridge and plants the garden at the next handoff when the heir spares the troll', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.enter('ruined-bridge');
		s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'spared', generation: 1 });
		s.die('willow-gate');
		const changes = s.kingdom.get().history[0]!.changes!;
		expect(changes.slice(0, 2).map((c) => [c.roomId, c.to, c.reason]).sort()).toEqual([
			['bridge-foot', 'garden', 'spared'],
			['ruined-bridge', 'mended', 'spared'],
		]);
		expect(changes[2]).toMatchObject({ roomId: 'willow-gate', reason: 'died' });
	});

	it('drops the span when a later heir slays it, and a stag spared in the forest changes nothing new', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'paid', generation: 1 });
		s.die('willow-gate');
		s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'seal-stone', outcome: 'spared', generation: 2 });
		s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'slain', generation: 2 });
		s.die('reed-shallows');
		expect(s.kingdom.get().rooms['ruined-bridge']).toMatchObject({ stateId: 'fallen', changedInGeneration: 3 });
		expect(s.kingdom.get().rooms['bridge-foot']!.stateId).toBe('cairn');
		expect(s.kingdom.get().history[1]!.changes!.map((c) => c.roomId)).not.toContain('seal-stone');
	});

	it('still mends the bridge and tells the sparing when the page reloads before the heir falls (#373)', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.enter('ruined-bridge');
		first.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'spared', generation: 1 });

		// The reload: a new session on the same storage, with nothing saved since the deed.
		const s = setup(first.storage);
		s.bus.emit('game:ready', { seed: 5 });
		s.die('willow-gate');
		expect(s.kingdom.get().history[0]!.changes!.slice(0, 2).map((c) => [c.roomId, c.to, c.reason]).sort()).toEqual([
			['bridge-foot', 'garden', 'spared'],
			['ruined-bridge', 'mended', 'spared'],
		]);
		expect(s.kingdom.get().inheritedChest.note!.text).toContain('I spared the troll, and it mended its bridge.');
	});

	it('records nothing when a friendly troll lets the heir pass', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'passed', generation: 1 });
		s.die('willow-gate');
		expect(s.kingdom.get().rooms['ruined-bridge']?.stateId ?? 'base').toBe('base');
	});
});

describe('the river\'s turn in play', () => {
	/** Reach the river in generation 1, then die three times: the heir of generation 4 meets the first turn. */
	const toFirstTurn = (s: ReturnType<typeof setup>) => {
		s.bus.emit('game:ready', { seed: 5 });
		s.enter('willow-gate');
		expect(s.debug.snapshot().riverReachedIn).toBe(1);
		s.die('willow-gate');
		s.die('stepping-stones');
		s.bus.emit('player:died', { position: at, roomId: 'weir', sourceId: 'rusher-1' });
	};

	it('is still told once when the page is reloaded on the title before play starts (#580)', () => {
		const first = setup();
		toFirstTurn(first);
		first.step(DT);
		// Two loads that never leave the title: the first applies the turn, and neither tells it.
		for (let i = 0; i < 2; i++) {
			const waiting = setup(first.storage, true);
			waiting.bus.emit('game:ready', { seed: 5 });
			expect(waiting.kingdom.get().generation).toBe(4);
			expect(waiting.of('region:event')).toEqual([]);
		}
		const played = setup(first.storage, true);
		played.bus.emit('game:ready', { seed: 5 });
		played.bus.emit('title:closed', {});
		expect(played.of('region:event')).toEqual(played.kingdom.get().regionEvents);
		expect(played.of('region:event')).toHaveLength(1);
		expect(played.of('room:changed').map((c) => c.roomId)).toEqual(expect.arrayContaining(played.of('region:event')[0]!.rooms));

		const next = setup(first.storage, true);
		next.bus.emit('game:ready', { seed: 5 });
		next.bus.emit('title:closed', {});
		expect(next.of('region:event')).toEqual([]);
		expect(next.of('room:changed')).toEqual([]);
	});

	it('fires one region:event after generation:started and before the room:changed lines, and saves it', () => {
		const s = setup();
		toFirstTurn(s);
		expect(s.of('region:event')).toEqual([]);
		s.step(HANDOFF_DELAY_S + 0.1);
		const [event] = s.of('region:event');
		expect(event).toMatchObject({ area: 'river', kind: 'flood', generation: 4 });
		expect(event!.rooms.length).toBeGreaterThan(0);
		expect(event!.rooms.length).toBeLessThanOrEqual(5);
		const types = s.types();
		const started = types.lastIndexOf('generation:started');
		expect(types.slice(started, started + 2)).toEqual(['generation:started', 'region:event']);
		expect(types.slice(started + 2).every((t) => t === 'room:changed')).toBe(true);
		const flooded = s.of('room:changed').filter((c) => c.reason === 'flood');
		expect(flooded.map((c) => c.roomId)).toEqual(event!.rooms);
		expect(s.of('generation:started').at(-1)!.changedRooms).toEqual(expect.arrayContaining(event!.rooms));
		expect(s.kingdom.get().regionEvents).toEqual([event]);
		// The heir's own history keeps to their deeds; the river's turn is its own record.
		expect(s.kingdom.get().history.at(-1)!.changes!.every((c) => c.reason !== 'flood')).toBe(true);
	});

	it('tells the next heir what the river did in the note, but keeps it out of the fallen heir\'s deeds', () => {
		const s = setup();
		toFirstTurn(s);
		const pending = s.debug.snapshot().pendingHeir as { region: { changes: RoomChange[] }; note: { text: string } };
		const turn = pending.region.changes;
		expect(turn.length).toBeGreaterThan(0);
		// One line for the whole turn (#359).
		expect(pending.note.text).toContain(turnLines(ROOMS, tellTurn(turn, s.kingdom.get().rooms))[0]);
		const own = s.kingdom.get().history.at(-1)!.changes!;
		expect(own.some((c) => c.reason === 'flood' || turn.some((t) => t.roomId === c.roomId))).toBe(false);
		s.step(HANDOFF_DELAY_S + 0.1);
		expect(s.kingdom.get().inheritedChest.note!.text).toBe(pending.note.text);
	});

	it('lands on the same river\'s turn after a reload mid-handoff, and for the same seed', () => {
		const first = setup();
		toFirstTurn(first);
		first.step(DT);
		const reloaded = setup(first.storage);
		reloaded.bus.emit('game:ready', { seed: 5 });
		const fresh = setup();
		toFirstTurn(fresh);
		fresh.step(HANDOFF_DELAY_S + 0.1);
		expect(first.of('region:event')).toEqual([]);
		expect(reloaded.of('region:event')).toEqual(fresh.of('region:event'));
		expect(reloaded.kingdom.get().regionEvents).toEqual(fresh.kingdom.get().regionEvents);
	});
});

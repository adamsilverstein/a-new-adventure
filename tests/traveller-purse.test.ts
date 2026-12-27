import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createLootSystem } from '../src/systems/loot';
import { createSurprisesSystem } from '../src/systems/surprises';
import { TRAVELLER } from '../src/systems/surprises/traveller';
import { START_ROOM } from '../src/systems/world/rooms';

/** The traveller's purse (#588) through loot/, which counts the coins, and surprises/, which keeps the promise. */
it('is never lost to a reload in the very frame it is handed over', async () => {
	const storage = new MemoryStorage();
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'purse', 1);
	const entities = new Entities();
	entities.player = { position: new Vector3(TRAVELLER.home.x + 1, 0, TRAVELLER.home.z), facing: new Vector3(0, 0, 1), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	const ctx = { scene: new Scene(), camera: new PerspectiveCamera(), physics: await createPhysics(), bus, kingdom, run: newRunState(), entities, rng: new Rng(1), debug: new Debug(), options: {}, time: { speed: 1 } } as unknown as GameContext;
	kingdom.update((s) => void (s.generation = 2));
	kingdom.slice('surprises', () => ({ generation: 2, rooms: 0, done: false, last: null, traveller: { generation: 1, heir: 'Bram', roomId: 'mushroom-ring', x: 0, z: 0, helped: true, repaid: null, mourned: false } }));
	const surprises = createSurprisesSystem();
	for (const system of [createLootSystem(), surprises]) system.init(ctx);
	entities.currentRoomId = START_ROOM;
	bus.emit('room:entered', { roomId: START_ROOM, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	let handed = false;
	bus.on('loot:give', () => (handed = true));
	for (let i = 0; i < 300 && !handed; i++) surprises.update!(1 / 60);
	expect(handed).toBe(true);
	// The page goes now, before the coins have moved, and is loaded again.
	const saved = new KingdomStore(storage, new EventBus<GameEvents>(), 'purse', 1).get();
	const { traveller } = saved.systems.surprises as { traveller: { repaid: number | null } };
	const { carried } = saved.systems.loot as { carried: { coins: number } | null };
	expect([traveller.repaid, carried?.coins]).toEqual([2, TRAVELLER.purse]);
});

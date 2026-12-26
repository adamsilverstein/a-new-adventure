import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { createEnemiesSystem } from '../src/systems/enemies';
import { AMBUSH_WAVES, ROOMS, ambushWave } from '../src/systems/world/rooms';

/** Ambushers on the real enemies/ (#588): the doors are shut until they are beaten, so none may stand about unaware. */
describe('an ambush wave', () => {
	it('comes for the heir from anywhere in the room', () => {
		const room = ROOMS['mushroom-ring']!;
		const corner = { x: room.size.width / 2 - 2, z: room.size.depth / 2 - 2 };
		for (const kind of ['weak-rusher', 'rusher', 'caster'] as const) {
			const bus = new EventBus<GameEvents>();
			const entities = new Entities();
			entities.currentRoomId = room.id;
			entities.player = { position: new Vector3(corner.x, 0, corner.z), controllable: true } as unknown as PlayerHandle;
			const debug = new Debug();
			const enemies = createEnemiesSystem();
			enemies.init({ bus, entities, debug, kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
			let told = false;
			bus.on('enemy:telegraph', () => (told = true));
			bus.emit('enemy:reinforce', { roomId: room.id, spawns: [{ id: 'danger-wave-1-1', kind, x: -corner.x, z: corner.z }] });
			for (let t = 0; t < 14 && !told; t += 1 / 60) enemies.update!(1 / 60);
			expect(told, kind).toBe(true);
		}
	});

	it('arrives in sight: no further from the heir than the screen shows', () => {
		const room = ROOMS['mushroom-ring']!;
		AMBUSH_WAVES.forEach((waves, level) => waves.forEach((_, wave) => {
			for (const s of ambushWave(room, 'base', level, wave, { x: 0, z: 0 }, 3)) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(7);
		}));
	});
});

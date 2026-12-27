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
import { ROOMS } from '../src/systems/world/rooms';

/** Seconds from walking into a room to each wind-up of one of its casters, on the real enemies/, for an heir who stands at `at`. */
function windUps(roomId: string, stateId: string, casterId: string, at: { x: number; z: number }): number[] {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	entities.currentRoomId = roomId;
	entities.player = { position: new Vector3(at.x, 0, at.z), controllable: true } as unknown as PlayerHandle;
	const enemies = createEnemiesSystem();
	enemies.init({ bus, entities, debug: new Debug(), kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
	const told: number[] = [];
	let time = 0;
	bus.on('enemy:telegraph', ({ id }) => void (id === `${roomId}:${casterId}` && told.push(time)));
	bus.emit('room:entered', { roomId, stateId, fromRoomId: 'river-seal' } as GameEvents['room:entered']);
	for (; time < 8; time += 1 / 60) enemies.update!(1 / 60);
	return told;
}

describe('the first bolt', () => {
	it('waits 2 s longer at the old ford, in every state of the room, and only the first', () => {
		for (const stateId of Object.keys(ROOMS['old-ford']!.states)) {
			const [first, second] = windUps('old-ford', stateId, 'caster-bank', { x: 3, z: -6.5 });
			expect(first, stateId).toBeCloseTo(3.2, 1);
			expect(second! - first!, stateId).toBeCloseTo(3, 1);
		}
	});

	it('comes as it did in the other river rooms', () => {
		expect(windUps('weir', 'base', 'pond-caster', { x: 2, z: 0 })[0]).toBeCloseTo(1.2, 1);
	});
});

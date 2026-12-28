import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createDeepSystem } from './index';
import { DEEP } from './rules';

function setup() {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 1);
	const time = { elapsed: 0 };
	const enemy = { kind: 'enemy', roomId: 'ferry-landing', health: 3, up: false, awake: () => enemy.up };
	const damageables = { get: () => ({ health: 3 }), all: () => [enemy] };
	const entities = { player: { controllable: true, position: { x: 0, y: 0, z: 1 } }, currentRoomId: 'ferry-landing', damageables };
	const debug = new Debug();
	const system = createDeepSystem();
	system.init({ bus, kingdom, time, entities, debug, scene: new Scene(), options: { skipIntro: true } } as unknown as GameContext);
	const enter = () => bus.emit('room:entered', { roomId: 'ferry-landing', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	const run = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds * 60); i++) {
			time.elapsed += 1 / 60;
			system.update!(1 / 60);
			system.frame!(0, 1 / 60);
		}
	};
	const now = () => debug.snapshot().deep as { ready: boolean; t: number | null; fled: boolean; seen: number | null };
	return { bus, kingdom, enemy, entities, enter, run, now };
}

const LINE = { id: 'place', text: 'x', speaker: null, position: null, durationMs: 2000, channel: 'bark' as const };

describe('when it comes', () => {
	it('comes to a quiet room once, and never to the family again', () => {
		const s = setup();
		s.enter();
		s.run(1);
		expect(s.now().t).not.toBeNull();
		s.run(DEEP.lasts);
		expect(s.now()).toMatchObject({ t: null, seen: s.kingdom.get().generation });
		s.bus.emit('room:exited', { roomId: 'ferry-landing' });
		s.enter();
		s.run(2);
		expect(s.now()).toMatchObject({ ready: false, t: null });
	});

	it('waits for an enemy to be beaten and for a line to go', () => {
		const s = setup();
		s.enemy.up = true;
		s.enter();
		s.run(3);
		expect(s.now().t).toBeNull();
		s.enemy.health = 0;
		s.bus.emit('bark:show', LINE);
		s.run(1.9);
		expect(s.now().t).toBeNull();
		s.run(1);
		expect(s.now().t).not.toBeNull();
	});

	it('sinks when an enemy wakes, and comes back later', () => {
		const s = setup();
		s.enter();
		s.run(2);
		s.enemy.up = true;
		s.run(0.2);
		expect(s.now().fled).toBe(true);
		s.run(0.4);
		expect(s.now()).toMatchObject({ t: null, seen: null });
		s.enemy.health = 0;
		s.run(1);
		expect(s.now().t).not.toBeNull();
	});

	it('never comes to a family that has met Old Tollan', () => {
		const s = setup();
		s.kingdom.get().guardians.troll = { met: [1], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'hostile' };
		s.enter();
		s.run(3);
		expect(s.now().t).toBeNull();
	});
});

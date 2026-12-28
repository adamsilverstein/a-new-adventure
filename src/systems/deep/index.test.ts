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

	it('sinks when an enemy wakes before its eyes are open, and comes back later', () => {
		const s = setup();
		s.enter();
		s.run(DEEP.quiet + 0.6);
		s.enemy.up = true;
		s.run(0.2);
		expect(s.now().fled).toBe(true);
		s.run(0.4);
		expect(s.now()).toMatchObject({ t: null, seen: null });
		s.enemy.health = 0;
		s.run(1);
		expect(s.now().t).not.toBeNull();
	});

	it('counts as seen once its eyes are open, whatever cuts it short after that', () => {
		for (const cut of ['enemy', 'leave'] as const) {
			const s = setup();
			s.enter();
			s.run(DEEP.quiet + DEEP.looks - 0.1);
			expect(s.now()).toMatchObject({ fled: false, seen: null });
			s.run(0.2);
			expect(s.now().seen).toBe(s.kingdom.get().generation);
			if (cut === 'enemy') {
				s.enemy.up = true;
				s.run(0.2);
				expect(s.now().fled).toBe(true);
				s.enemy.health = 0;
			} else {
				s.bus.emit('room:exited', { roomId: 'ferry-landing' });
				s.enter();
			}
			s.run(DEEP.lasts + 1);
			expect(s.now()).toMatchObject({ ready: false, t: null });
		}
	});

	it('leaves the room to a surprise, from its first sign until it is over', () => {
		const at = { roomId: 'ferry-landing' };
		const over: [string, (s: ReturnType<typeof setup>) => void][] = [
			['called off', (s) => s.bus.emit('surprise:called-off', { event: 'ambush', ...at })],
			['ended', (s) => s.bus.emit('surprise:ended', { event: 'ambush', generation: 1, won: true, ...at })],
			['a new run', (s) => s.bus.emit('run:started', { roomId: 'ferry-landing' } as never)],
			['left', (s) => (s.bus.emit('room:exited', at), s.enter())],
		];
		for (const [how, end] of over) {
			const s = setup();
			s.enter();
			s.run(0.3);
			s.bus.emit('surprise:warned', { event: 'ambush', seconds: 1.5, ...at });
			s.run(3);
			expect(s.now().t, how).toBeNull();
			end(s);
			s.run(1);
			expect(s.now().t, how).not.toBeNull();
		}
		const s = setup();
		s.enter();
		s.run(1);
		s.bus.emit('surprise:started', { event: 'runaway', generation: 1, ...at });
		s.run(0.1);
		expect(s.now().fled).toBe(true);
	});

	it('never comes to a family that has met Old Tollan', () => {
		const s = setup();
		s.kingdom.get().guardians.troll = { met: [1], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'hostile' };
		s.enter();
		s.run(3);
		expect(s.now().t).toBeNull();
	});
});

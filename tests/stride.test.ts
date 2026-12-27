import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createCombatSystem } from '../src/systems/combat';
import { createEnemiesSystem } from '../src/systems/enemies';
import { createPlayerSystem } from '../src/systems/player';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';
import { PitTracker } from '../src/systems/world/pits';

const DT = 1 / 60;
const RUN = DEFAULT_TUNING.runSpeed;
/** A room of no size, with nothing in it but what a test puts there. */
const ROOM = 'nowhere';

/** The real heir, enemies and combat rules in one empty room, stepped in the game's own order. */
async function setup({ known = true, generation = 2, room = ROOM } = {}) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'stride-test', 1);
	kingdom.update((k) => void (k.generation = generation));
	kingdom.room(room).visited = known;
	const held = new Set<string>();
	let move = { x: 1, y: 0 };
	const debug = new Debug();
	const entities = new Entities();
	const ctx = {
		scene: new Scene(), bus, kingdom, entities, debug,
		time: { inHitStop: false, elapsed: 0 },
		options: { skipIntro: true },
		camera: new PerspectiveCamera(),
		physics: await createPhysics(),
		run: newRunState(),
		rng: new Rng(1),
		settings: { get: () => ({ damageTaken: 1 }) },
		input: { move: () => move, pressed: (a: string) => held.has(a), pressedByMouse: () => false, pointer: { x: 0, y: 0, moves: 0 }, device: 'gamepad' },
	} as unknown as GameContext;
	const systems = [createPlayerSystem(), createEnemiesSystem(), createCombatSystem()];
	for (const s of systems) s.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { do(name: string, ...args: unknown[]): unknown };
	bus.emit('run:started', { runId: 'r1' } as never);
	entities.currentRoomId = room;
	bus.emit('room:entered', { roomId: room, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	const heir = entities.player!;
	const step = (...press: string[]) => {
		press.forEach((a) => held.add(a));
		for (const s of systems) s.update?.(DT);
		held.clear();
		return Math.hypot(heir.velocity.x, heir.velocity.z);
	};
	return {
		bus, entities, kingdom, game, heir, step,
		steer: (x: number, y: number) => (move = { x, y }),
		run(seconds: number) {
			let speed = 0;
			for (let i = 0; i < Math.round(seconds / DT); i++) speed = step();
			return speed;
		},
	};
}

describe('hitting their stride', () => {
	it('happens in a room the family knows', async () => {
		expect((await setup()).run(3)).toBeCloseTo(RUN * 1.25, 1);
	});

	it('starts sooner once no enemy is left, awake or asleep', async () => {
		const s = await setup();
		expect(s.run(1.3)).toBeGreaterThan(RUN * 1.2);
		const asleep = await setup();
		asleep.game.do('spawnEnemy', 'rusher', 60, 0);
		expect(asleep.run(1.3)).toBeLessThanOrEqual(RUN + 1e-3);
		expect(asleep.run(1)).toBeGreaterThan(RUN * 1.2);
	});

	it('does not happen where the family has not been, or where this heir finds a change', async () => {
		expect((await setup({ known: false })).run(3)).toBeLessThanOrEqual(RUN + 1e-3);
		const s = await setup();
		s.kingdom.room(ROOM).changedInGeneration = 2;
		expect(s.run(3)).toBeLessThanOrEqual(RUN + 1e-3);
	});

	it('gives way to anything more pressing: a guardian not settled with, or whatever sets `hurried`', async () => {
		const s = await setup();
		s.run(3);
		s.bus.emit('guardian:encountered', { guardianId: 'old-stag', roomId: ROOM, disposition: 'hostile', generation: 2 });
		expect(s.run(0.1)).toBeLessThanOrEqual(RUN + 1e-3);
		s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: ROOM, outcome: 'spared', generation: 2 });
		expect(s.run(3)).toBeGreaterThan(RUN * 1.2);
		s.entities.hurried = true;
		expect(s.run(0.1)).toBeLessThanOrEqual(RUN + 1e-3);
	});

	it('waits for a surprise to be over, between its waves too', async () => {
		const s = await setup();
		s.run(3);
		s.bus.emit('surprise:warned', { event: 'ambush', roomId: ROOM, seconds: 1 });
		expect(s.run(0.1)).toBeLessThanOrEqual(RUN + 1e-3);
		s.bus.emit('surprise:started', { event: 'ambush', roomId: ROOM, generation: 2 });
		expect(s.run(3)).toBeLessThanOrEqual(RUN + 1e-3);
		s.bus.emit('surprise:ended', { event: 'ambush', roomId: ROOM, generation: 2, won: true });
		expect(s.run(3)).toBeGreaterThan(RUN * 1.2);
	});

	it('is over when a swarm has heard its neighbour, though it has yet to set off', async () => {
		const s = await setup({ room: 'mushroom-ring' });
		s.game.do('clearEnemies');
		s.run(3);
		// The room's walls keep these two well behind the heir.
		s.game.do('spawnEnemy', 'swarm', 0, 0, 4);
		const struck = s.game.do('spawnEnemy', 'rusher', 0, 5) as string;
		expect(s.run(1)).toBeGreaterThan(RUN * 1.2);
		let heard = false;
		s.bus.on('enemy:alarmed', () => (heard = true));
		const foe = s.entities.damageables.get(struck)!;
		foe.health = 0;
		const blow = { attackerId: 'player', amount: 9, direction: { x: 1, y: 0, z: 0 }, knockback: 0, position: foe.position() };
		foe.onHit!(blow);
		foe.onDeath!(blow);
		for (let i = 0; i < 120 && !heard; i++) s.step();
		expect(heard).toBe(true);
		expect(s.run(0.1)).toBeLessThanOrEqual(RUN + 1e-3);
	});

	for (const kind of ['rusher', 'caster', 'swarm', 'tank'] as const) {
		it(`is over a tenth of a second after a ${kind} wakes, whatever the heir does next`, async () => {
			for (const press of [null, 'dash', 'attack']) {
				const s = await setup();
				// Asleep well ahead of a heir who gets there at full stride.
				s.game.do('spawnEnemy', kind, 32, 1, 4);
				let awake = 0;
				let fastest = 0;
				let before = 0;
				for (let i = 0; i < 6 / DT && awake < 60; i++) {
					const speed = awake === 3 && press ? s.step(press) : s.step();
					if (!awake) before = speed;
					if (awake > 6 && !s.heir.dashing) fastest = Math.max(fastest, speed);
					if (s.entities.foesAwake) awake++;
				}
				expect(awake).toBe(60);
				expect(before).toBeGreaterThan(RUN * 1.2);
				expect(fastest).toBeLessThanOrEqual(RUN + 1e-3);
			}
		});
	}

	it('changes nothing in a fight: the same presses land the same in a known room and a new one', async () => {
		const fight = async (known: boolean) => {
			const s = await setup({ known });
			s.game.do('spawnEnemy', 'rusher', 5, 0);
			s.game.do('spawnEnemy', 'caster', 6, 3);
			const log: unknown[] = [];
			s.bus.on('player:damaged', (e) => log.push(['hurt', e.amount]));
			s.bus.on('enemy:hit', () => log.push('hit'));
			for (let i = 0; i < 12 / DT; i++) {
				s.steer(Math.cos(i / 40), Math.sin(i / 40));
				s.step(...(i % 23 === 0 ? ['attack'] : []), ...(i % 97 === 0 ? ['dash'] : []));
				if (s.entities.foesAwake) log.push(s.heir.position.x, s.heir.position.z);
			}
			return log;
		};
		const known = await fight(true);
		expect(known).toEqual(await fight(false));
		expect(known).toContain('hit');
	});

	it('makes no gap jumpable: a dash clears the same width, and running in still falls', async () => {
		const cross = async (known: boolean, width: number, dashes: boolean) => {
			const s = await setup({ known });
			const from = 24;
			const pits = new PitTracker();
			pits.reset([{ x: from + width / 2, z: 0, w: width, d: 10 }], { x: 0, z: 0 });
			for (let i = 0; i < 6 / DT; i++) {
				// From the last step before the edge, wherever that falls.
				const next = s.heir.position.x + s.heir.velocity.x * DT;
				s.step(...(dashes && next < from && next + s.heir.velocity.x * DT >= from ? ['dash'] : []));
				if (pits.step(s.heir.position, s.heir.dashing)) return 'fell';
				if (s.heir.position.x > from + width + 0.5) return 'over';
			}
			return 'stuck';
		};
		for (const width of [2, 2.5, 3, 4, 4.5, 5]) expect([width, await cross(true, width, true)]).toEqual([width, await cross(false, width, true)]);
		expect(await cross(true, 2, true)).toBe('over');
		expect(await cross(true, 5, true)).toBe('fell');
		expect(await cross(true, 1.5, false)).toBe('fell');
	});
});

import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics, groups, Layer } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraSystem } from '../src/systems/camera';
import { groundHalfExtents, RIG } from '../src/systems/camera/framing';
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
async function setup({ known = true, generation = 2, room = ROOM, camera = false } = {}) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'stride-test', 1);
	kingdom.update((k) => void (k.generation = generation));
	kingdom.room(room).visited = known;
	const held = new Set<string>();
	let move = { x: 1, y: 0 };
	const time = { inHitStop: false, elapsed: 0, slow: 1, fall: { on: false, near: 0 } };
	/** When Attack went down, or null while it is up. */
	let down: number | null = null;
	const debug = new Debug();
	const entities = new Entities();
	const ctx = {
		scene: new Scene(), bus, kingdom, entities, debug,
		time,
		overlay: { querySelector: () => null, querySelectorAll: () => [] },
		options: { skipIntro: true },
		camera: new PerspectiveCamera(40, 1280 / 720),
		physics: await createPhysics(),
		run: newRunState(),
		rng: new Rng(1),
		settings: { get: () => ({ damageTaken: 1 }) },
		input: { move: () => move, pressed: (a: string) => held.has(a), pressedByMouse: () => false, pressGap: () => Infinity, held: (a: string) => a === 'attack' && down !== null, heldByMouse: () => false, heldSeconds: () => (down === null ? 0 : time.elapsed - down), pointer: { x: 0, y: 0, moves: 0 }, device: 'gamepad' },
	} as unknown as GameContext;
	const systems = [createPlayerSystem(), createEnemiesSystem(), createCombatSystem()];
	for (const s of systems) s.init(ctx);
	const film = camera ? createCameraSystem() : null;
	film?.init(ctx);
	let awake = false;
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { do(name: string, ...args: unknown[]): unknown; camera?: { focus: { x: number; z: number } } };
	bus.emit('run:started', { runId: 'r1' } as never);
	entities.currentRoomId = room;
	bus.emit('room:entered', { roomId: room, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	const heir = entities.player!;
	const step = (...press: string[]) => {
		press.forEach((a) => held.add(a));
		time.elapsed += DT;
		for (const s of systems) {
			s.update?.(DT);
			if (awake) entities.foesAwake = true;
		}
		held.clear();
		return Math.hypot(heir.velocity.x, heir.velocity.z);
	};
	return {
		bus, entities, kingdom, game, heir, step,
		draw: (dt: number) => film!.frame!(1, dt),
		/** Where the heir's feet are on a 1280x720 screen, px. */
		onScreen: () => {
			ctx.camera.updateMatrixWorld();
			const p = new Vector3(heir.position.x, 0, heir.position.z).project(ctx.camera);
			return { sx: p.x * 640, sy: p.y * 360 };
		},
		focus: () => ({ x: game.camera!.focus.x, z: game.camera!.focus.z }),
		keepAwake: () => (awake = true),
		/** A solid block two metres across. */
		block({ x, z }: { x: number; z: number }) {
			const { rapier, world } = ctx.physics;
			world.createCollider(rapier.ColliderDesc.cuboid(1, 2, 1).setTranslation(x, 1, z).setCollisionGroups(groups(Layer.static, 0xffff)));
			world.step();
		},
		/** Attack goes down and stays there, or comes up. */
		holdAttack(on: boolean) {
			down = on ? time.elapsed : null;
			if (on) held.add('attack');
		},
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

	it('treats the rooms this heir was first into as new to them, before and after a reload, and as known to the next', async () => {
		for (const generation of [1, 2]) {
			const s = await setup({ known: false, generation });
			s.kingdom.visit(ROOM);
			expect(s.run(3), 'before').toBeLessThanOrEqual(RUN + 1e-3);
			s.bus.emit('run:started', { runId: 'reloaded' } as never);
			expect(s.run(3), 'after').toBeLessThanOrEqual(RUN + 1e-3);
			s.kingdom.update((k) => void k.generation++);
			s.bus.emit('run:started', { runId: 'next' } as never);
			expect(s.run(3), 'the next heir').toBeGreaterThan(RUN * 1.2);
		}
	});

	it('comes in a room this heir has been in and left, new or changed though it was to them, until their life ends (#752)', async () => {
		for (const known of [false, true]) {
			const s = await setup({ known });
			if (known) s.kingdom.room(ROOM).changedInGeneration = 2;
			else s.kingdom.visit(ROOM);
			const enter = (roomId: string) => {
				s.bus.emit('room:exited', { roomId: s.entities.currentRoomId! });
				s.entities.currentRoomId = roomId;
				s.kingdom.visit(roomId);
				s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			};
			expect(s.run(3), 'first time').toBeLessThanOrEqual(RUN + 1e-3);
			enter('elsewhere');
			expect(s.run(3), 'another new room').toBeLessThanOrEqual(RUN + 1e-3);
			enter(ROOM);
			expect(s.run(3), 'back again').toBeCloseTo(RUN * 1.25, 1);
			// The next heir finds it changed: it is new to them.
			s.kingdom.update((k) => void k.generation++);
			s.kingdom.room(ROOM).changedInGeneration = 3;
			s.bus.emit('run:started', { runId: 'next' } as never);
			expect(s.run(3), 'the next heir').toBeLessThanOrEqual(RUN + 1e-3);
		}
	});

	it('ends with a held Attack as with a press, and stays away while its swings go on', async () => {
		const s = await setup();
		s.run(3);
		expect(s.heir.stride).toBe(1);
		let swings = 0;
		s.bus.on('player:attack', () => swings++);
		s.holdAttack(true);
		for (let i = 0; i < 4 / DT; i++) {
			s.step();
			expect(s.heir.stride).toBe(0);
		}
		expect(swings).toBeGreaterThanOrEqual(6);
		s.holdAttack(false);
		s.run(3);
		expect(s.heir.stride).toBe(1);
	});

	it('comes to a worn stick that only gets four fifths of the way out', async () => {
		const s = await setup();
		s.steer(0.8, 0);
		s.run(3);
		expect(s.heir.stride).toBe(1);
		s.steer(0.75, 0);
		s.run(0.2);
		expect(s.heir.stride).toBe(0);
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

describe('the picture at the end of a stride (#640)', () => {
	/** Frame lengths, seconds: steady ones, and 60 a second with one in seven dropped. */
	const FRAMES = { '30 a second': [1 / 30], '60 a second': [1 / 60], '120 a second': [1 / 120], 'dropped frames': [...Array<number>(6).fill(1 / 60), 1 / 12] };

	/** A heir running, with the game's own camera, drawn at the given frames. */
	async function film(frames: readonly number[], { known = true, way = { x: 1, y: 0 } } = {}) {
		const game = await setup({ known, camera: true });
		game.steer(way.x, way.y);
		let left = 0;
		let n = 0;
		/** Runs on, and gives where the picture was at each frame. */
		const roll = (seconds: number, ...press: string[]) => {
			const seen: { t: number; dt: number; x: number; z: number; sx: number; sy: number; heir: { x: number; z: number } }[] = [];
			for (let t = 0; t < seconds; ) {
				const dt = frames[n++ % frames.length]!;
				t += dt;
				for (left += dt; left >= DT - 1e-9; left -= DT) game.step(...press.splice(0));
				game.draw(dt);
				seen.push({ t, dt, ...game.focus(), ...game.onScreen(), heir: { x: game.heir.position.x, z: game.heir.position.z } });
			}
			return seen;
		};
		return { ...game, roll };
	}

	/** The slowest the picture goes along +x, metres a second. */
	const slowest = (seen: { dt: number; x: number }[]) => Math.min(...seen.slice(1).map((s, i) => (s.x - seen[i]!.x) / s.dt));

	describe.each(Object.entries(FRAMES))('at %s', (_, frames) => {
		it('never goes back when a dash ends it', async () => {
			const game = await film(frames);
			game.roll(3);
			expect(game.heir.stride).toBe(1);
			const seen = [...game.roll(0.05), ...game.roll(1.2, 'dash')];
			expect(slowest(seen)).toBeGreaterThan(-0.01);
		});

		it('never goes back when they run into a block', async () => {
			const game = await film(frames);
			game.block({ x: 24, z: 0 });
			const seen = game.roll(5);
			expect(Math.max(...seen.map((s) => s.heir.x))).toBeLessThan(24);
			expect(game.heir.stride).toBe(0);
			expect(slowest(seen)).toBeGreaterThan(-0.01);
		});

		it('never goes back when they let go', async () => {
			const game = await film(frames);
			const seen = game.roll(3);
			game.steer(0, 0);
			seen.push(...game.roll(1.5));
			expect(slowest(seen)).toBeGreaterThan(-0.01);
		});
	});

	/** How far the heir slides on the screen within 0.4 s of `end`, px. */
	const slide = async (frames: readonly number[], end: (game: Awaited<ReturnType<typeof film>>) => void, after = 0) => {
		const game = await film(frames, { way: { x: 0, y: 1 } });
		for (let i = 0; i < 300 && game.heir.stride !== 1; i++) game.roll(DT);
		expect(game.heir.stride).toBe(1);
		const before = game.roll(after || DT).at(-1)!;
		end(game);
		const seen = [before, ...game.roll(0.4)];
		const range = (v: number[]) => Math.max(...v) - Math.min(...v);
		return { px: Math.hypot(range(seen.map((s) => s.sx)), range(seen.map((s) => s.sy))), seen };
	};

	it.each(Object.entries(FRAMES))('does not lurch as something wakes, at %s', async (_, frames) => {
		// As the stride is first full and the view still opening, and later.
		for (const after of [0, 0.3, 1]) expect((await slide([DT], (game) => (game.entities.hurried = true), after)).px, `${after} s in`).toBeLessThan(10);
		const { seen } = await slide(frames, (game) => (game.entities.hurried = true), 1);
		// Over a tenth of a second or so: a step is not a frame, so one frame alone says little.
		for (let i = 6; i < seen.length; i++) {
			const [a, b] = [seen[i - 6]!, seen[i]!];
			const seconds = seen.slice(i - 5, i + 1).reduce((sum, s) => sum + s.dt, 0);
			expect((b.z - a.z) / seconds).toBeGreaterThan(RUN * 0.6);
		}
	});

	it('turns with the heir without a lurch', async () => {
		for (const after of [0, 0.3, 1]) expect((await slide([DT], (game) => game.steer(0, -1), after)).px, `${after} s in`).toBeLessThan(25);
	});

	it('opens up within about half a second of full stride', async () => {
		const game = await film([DT]);
		while (game.heir.stride !== 1) game.roll(DT);
		const lead = () => game.focus().x - game.heir.position.x;
		game.roll(0.5);
		const soon = lead();
		game.roll(2);
		expect(soon / lead()).toBeGreaterThan(0.75);
	});

	it('is where it always was again once they have run on', async () => {
		const [strode, ran] = [await film([DT]), await film([DT], { known: false })];
		const offset = (game: typeof strode) => {
			game.roll(3);
			game.roll(0.3, 'dash');
			game.entities.hurried = true;
			const last = game.roll(3).at(-1)!;
			return last.x - last.heir.x;
		};
		expect(Math.abs(offset(strode) - offset(ran))).toBeLessThan(0.1);
	});

	it.each([
		['stands', { x: 0, y: 0 }],
		['runs on', { x: 0, y: 1 }],
		['turns on it', { x: 0, y: -1 }],
	])('shows an enemy that wakes behind an heir who then %s as soon as one from an ordinary run', async (_, then) => {
		const { near } = groundHalfExtents(RIG, 16 / 9);
		/** Seconds from its waking until its feet are above the bottom edge, for an heir running away from the camera. */
		const seenAfter = async (known: boolean) => {
			const game = await film([DT], { known, way: { x: 0, y: 1 } });
			game.roll(3);
			const at = game.heir.position;
			const foe = { x: at.x, z: at.z + 7 };
			game.entities.foesAwake = true;
			game.keepAwake();
			game.steer(then.x, then.y);
			return game.roll(3).find((s) => {
				const [dx, dz] = [s.heir.x - foe.x, s.heir.z - foe.z];
				const far = Math.hypot(dx, dz);
				foe.x += (dx / far) * 7.5 * s.dt;
				foe.z += (dz / far) * 7.5 * s.dt;
				return foe.z < s.z + near;
			})!.t;
		};
		expect(await seenAfter(true)).toBeLessThanOrEqual((await seenAfter(false)) + 0.2);
	});
});

import * as RiverKit from '@art/kit/river/index';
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
import { createEbbSystem } from '../src/systems/ebb';
import { EBB, EBB_ROOMS, onBed, reachOf } from '../src/systems/ebb/rules';
import { createPlayerSystem } from '../src/systems/player';
import { buildRoom } from '../src/systems/world/build';
import { createMaterials } from '../src/systems/world/materials';
import { ROOMS } from '../src/systems/world/rooms';
import { BOAT } from '../src/systems/world/rooms/boats';

/** The real heir, room with Minnow's boat on its bank, colliders and event: only the picture is missing. */
const DT = 1 / 60;
const physics = await createPhysics();
const mats = createMaterials();
const places = Object.entries(EBB_ROOMS).flatMap(([id, room]) => Object.keys(room.bank).map((state) => [id, state] as const));

async function setup(roomId: string, stateId: string) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'ebb-climb', 1);
	const move = { x: 0, y: 0 };
	const ctx = {
		scene: new Scene(), camera: new PerspectiveCamera(), renderer: { domElement: { addEventListener() {} } }, physics, bus, kingdom,
		time: { inHitStop: false, elapsed: 0 }, options: {}, run: newRunState(), entities: new Entities(), rng: new Rng(1), debug: new Debug(),
		settings: { get: () => ({ damageTaken: 1 }) },
		overlay: { querySelector: () => null, querySelectorAll: () => [] },
		input: { move: () => ({ ...move }), pressed: () => false, held: () => false, heldSeconds: () => 0, heldByMouse: () => false, pressedByMouse: () => false, pointer: { x: 0, y: 0 }, device: 'keyboard' },
	} as unknown as GameContext;
	const def = ROOMS[roomId]!;
	kingdom.room(roomId).stateId = stateId;
	const room = buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: RiverKit }, def, { ...def.states[stateId]!, blocks: [...def.states[stateId]!.blocks, BOAT[roomId]!.block] });
	const heir = createPlayerSystem();
	const ebb = createEbbSystem();
	heir.init(ctx);
	ebb.init(ctx);
	ctx.entities.currentRoomId = roomId;
	const player = ctx.entities.player!;
	player.controllable = true;
	const hook: Record<string, unknown> = {};
	ctx.debug.install(hook, {});
	const game = hook.__game as { do(name: string): void; ebb: { phase: string | null; hurt: boolean; climbing: boolean; armed: string | null; stage: { warm: boolean } | null } };
	const step = () => {
		ctx.time.elapsed += DT;
		heir.update!(DT);
		ebb.update!(DT);
		physics.world.step();
	};
	const frame = () => {
		heir.frame!(1, DT);
		ebb.frame!(1, DT);
	};
	return {
		bus, ctx, game, player, move, step, frame,
		/** Start it and go on to a phase with the heir waiting on the lawn. */
		async to(phase: string) {
			game.do('armEbb');
			for (let i = 0; i < 400 && !game.ebb.armed; i++) await new Promise((r) => setTimeout(r, 5));
			for (let i = 0; i < 4; i++) frame();
			player.teleport({ x: -3.5, y: 0, z: 0 });
			game.do('startEbb');
			for (let i = 0; i < 60 * 30 && game.ebb.phase !== phase; i++) step();
			expect(game.ebb.phase).toBe(phase);
		},
		dispose() {
			ebb.dispose!();
			heir.dispose!();
			room.dispose();
		},
	};
}

describe.each(places)('the bed of %s, %s', (roomId, stateId) => {
	const reach = reachOf(roomId, stateId)!;

	it('lets an heir who holds straight towards the bank out, from every half metre of it', { timeout: 120_000 }, async () => {
		const stuck: string[] = [];
		const climbed: number[] = [];
		let slowest = 0;
		let taken = false;
		for (let x = reach.x0 + 0.5; x <= reach.x1 - 0.5; x += 0.5) {
			for (const z of [reach.z1 - 1, reach.z1 - 2.9]) {
				const s = await setup(roomId, stateId);
				await s.to('roar');
				s.player.teleport({ x, y: 0, z });
				// A moment to see it coming.
				for (let t = 0; t < 0.3; t += DT) s.step();
				s.move.y = 1;
				let out: number | null = null;
				let t = 0;
				let climbs = 0;
				for (; s.game.ebb.phase === 'roar' || s.game.ebb.phase === 'wave'; t += DT) {
					const was = s.game.ebb.climbing;
					s.step();
					if (s.game.ebb.climbing && !was) climbs++;
					// Or the on-screen controls would go, and the thumb's hold on them with it.
					if (!s.player.controllable) taken = true;
					if (out === null && !onBed(s.player.position, reach)) out = t;
					if (out !== null && !s.game.ebb.climbing && t > out + 0.2) break;
				}
				if (out !== null) slowest = Math.max(slowest, out);
				if (climbs) climbed.push(x);
				const { hurt } = s.game.ebb;
				if (hurt || out === null || onBed(s.player.position, reach)) stuck.push(`${x}, ${z}: ${hurt ? 'hurt' : 'stopped'} at ${s.player.position.x.toFixed(2)}, ${s.player.position.z.toFixed(2)}`);
				s.dispose();
			}
		}
		expect(stuck).toEqual([]);
		// Going over costs little, and where nothing stands in the way they just run.
		expect(slowest).toBeLessThan(1.6);
		expect(taken).toBe(false);
		expect(climbed).toContain(-7);
		expect(climbed).toContain(1.5);
		expect(climbed).not.toContain(3);
	});

	it('brings down whoever stood in the far shallows, and keeps everyone off that bank after', async () => {
		const s = await setup(roomId, stateId);
		await s.to('hush');
		s.player.teleport({ x: -2, y: 0, z: reach.z0 + 0.5 });
		for (let t = 0; t < 2.5; t += DT) s.step();
		expect(s.game.ebb.phase).toBe('draw');
		const down = s.player.position.z;
		expect(down).toBeGreaterThan(reach.z0 + 1);
		s.move.y = -1;
		for (let t = 0; t < 1; t += DT) s.step();
		expect(s.player.position.z).toBeGreaterThan(reach.z0 + 1);
		expect(s.player.controllable).toBe(true);
		s.dispose();
	});

	it("throws the wave's gold to where an heir running ahead of it will be", async () => {
		const s = await setup(roomId, stateId);
		await s.to('open');
		const { chest } = EBB_ROOMS[roomId]!;
		s.player.teleport({ x: chest.x - 1.2, y: 0, z: -5.4 });
		s.ctx.entities.interactables.get(`${roomId}:ebb-wreck`)!.interact();
		for (let t = 0; t < 1.2; t += DT) s.step();
		const lands: { at: number; x: number }[] = [];
		s.bus.on('loot:strew', ({ piles }) => lands.push({ at: s.ctx.time.elapsed + EBB.flies, x: piles[0]!.to!.x }));
		s.move.x = -1;
		const near: number[] = [];
		for (let t = 0; t < 2; t += DT) {
			s.step();
			for (const l of lands) if (Math.abs(l.at - s.ctx.time.elapsed) < DT / 2 + 1e-6 && s.player.position.x > reach.x0 + EBB.shy) near.push(Math.abs(s.player.position.x - l.x));
		}
		expect(near.length).toBeGreaterThan(0);
		// Further west than `shy` none lands. The pull of a coin reaches 3.2 m.
		for (const d of near) expect(d).toBeLessThan(3);
		s.dispose();
	});

	it("leaves an heir who pushes at the wreck's chest before the roar where they are", async () => {
		const s = await setup(roomId, stateId);
		await s.to('open');
		const { chest } = EBB_ROOMS[roomId]!;
		s.player.teleport({ x: chest.x, y: 0, z: chest.z - 1.1 });
		s.move.y = 1;
		for (let t = 0; t < 1.5; t += DT) {
			s.step();
			expect(s.game.ebb.climbing).toBe(false);
		}
		s.dispose();
	});
});

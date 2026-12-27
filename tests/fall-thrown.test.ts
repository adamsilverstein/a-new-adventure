import { buildHeir, lookFor } from '@art/index';
import * as RiverKit from '@art/kit/river/index';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics, groups, Layer } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene, Vector3, type SkinnedMesh } from 'three';
import { expect, it } from 'vitest';
import { createCombatSystem } from '../src/systems/combat';
import { createLootSystem } from '../src/systems/loot';
import { createPlayerSystem } from '../src/systems/player';
import { FALLEN_LENGTH, HALF_WIDTH, THROWN_MOST } from '../src/systems/player/fall-way';
import { buildRoom } from '../src/systems/world/build';
import { createMaterials } from '../src/systems/world/materials';
import { ROOMS } from '../src/systems/world/rooms';

/** An heir struck down in water is thrown to the bank (#661): on the real heir, in every room with water, with every door shut that starts shut. */
const mats = createMaterials();
const physics = await createPhysics();
const wetRooms = Object.entries(ROOMS).flatMap(([id, def]) => Object.entries(def.states).filter(([, s]) => s.blocks.some((b) => b.kind === 'water')).map(([state]) => [id, state] as const));

/** The real heir in one room, as built. */
function enter(id: string, stateId: string) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const ctx = {
		scene: new Scene(), camera: new PerspectiveCamera(), physics, bus, entities, debug: new Debug(), run: newRunState(), options: {}, time: { inHitStop: false, elapsed: 0, slow: 1 },
		kingdom: new KingdomStore(new MemoryStorage(), bus, 'thrown', 1),
		overlay: { querySelector: () => null, querySelectorAll: () => [] },
	} as unknown as GameContext;
	const def = ROOMS[id]!;
	const state = def.states[stateId]!;
	const room = buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: def.area === 'river' ? RiverKit : null }, def, state);
	const player = createPlayerSystem();
	player.init(ctx);
	entities.currentRoomId = id;
	entities.dry = room.dry;
	const heir = entities.player!;
	return { bus, ctx, entities, heir, player, room, def, state };
}

it.each(wetRooms)('lies whole on dry ground, and is never thrown through a wall, a hedge or a shut door: %s:%s', (id, stateId) => {
	const { bus, entities, heir, player, room, def, state } = enter(id, stateId);
	const { rapier, world } = physics;
	const solid = groups(Layer.player, Layer.static);
	const at = new rapier.Ball(0.35);
	const still = { x: 0, y: 0, z: 0, w: 1 };
	const wrong: string[] = [];
	const { width, depth } = def.size;
	world.step();
	/** Spots of the drawn body, head to feet and elbow to elbow, that are over water or a hole. */
	const hangs = (x: number, z: number, fx: number, fz: number) => {
		let over = 0;
		for (let a = 0; a <= FALLEN_LENGTH; a += 0.1) for (let s = 0.02 - HALF_WIDTH; s <= HALF_WIDTH; s += 0.096) if (!room.dry(x + fx * a - fz * s, z + fz * a + fx * s)) over++;
		return over;
	};
	const body = new rapier.Capsule(0.45, 0.43);
	/** Whether there is any place clearly in reach where the whole body would lie dry and clear of walls, by trying them all. */
	const fits = (x: number, z: number) => {
		for (let t = 0; t < 48; t++) {
			const way = { x: Math.sin((t / 48) * 2 * Math.PI), y: 0, z: Math.cos((t / 48) * 2 * Math.PI) };
			const free = world.castShape({ x, y: 0.9, z }, still, way, body, 0, THROWN_MOST - 0.2, false, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid)?.time_of_impact ?? THROWN_MOST - 0.2;
			// The cast now and then goes through what the body all but touches; a ray doesn't.
			const wall = world.castRay(new rapier.Ray({ x, y: 0.4, z }, way), THROWN_MOST, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid)?.timeOfImpact ?? Infinity;
			for (let m = 0; m <= Math.min(free, wall - 0.4); m += 0.1) {
				const [px, pz] = [x + way.x * m, z + way.z * m];
				if (!room.dry(px, pz)) continue;
				for (let f = 0; f < 8; f++) {
					const dir = { x: Math.sin((f / 8) * 2 * Math.PI), y: 0, z: Math.cos((f / 8) * 2 * Math.PI) };
					if (hangs(px, pz, dir.x, dir.z) === 0 && !world.castRay(new rapier.Ray({ x: px, y: 0.4, z: pz }, dir), FALLEN_LENGTH, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid)) return true;
				}
			}
		}
		return false;
	};
	for (const water of state.blocks.filter((b) => b.kind === 'water')) {
		for (let x = water.x - water.w / 2 - 0.4; x < water.x + water.w / 2 + 0.6; x += 0.9) {
			for (let z = water.z - water.d / 2 - 0.4; z < water.z + water.d / 2 + 0.6; z += 0.9) {
				if (Math.abs(x) > width / 2 - 0.4 || Math.abs(z) > depth / 2 - 0.4) continue;
				// Only where an heir can stand.
				if (!room.dry(x, z) && !state.blocks.some((b) => b.kind === 'water' && Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)) continue;
				if (world.intersectionWithShape({ x, y: 0.6, z }, still, at, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid)) continue;
				bus.emit('run:started', { runId: 'r' } as never);
				heir.teleport({ x, y: 0, z });
				heir.facing.set(0, 0, -1);
				entities.damageables.get('player')!.onDeath!({} as never);
				const to = { x: heir.position.x - x, z: heir.position.z - z };
				const far = Math.hypot(to.x, to.z);
				const hit = far > 0 && world.castRay(new rapier.Ray({ x, y: 0.4, z }, { x: to.x / far, y: 0, z: to.z / far }), far, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid);
				const say = (what: string) => wrong.push(`${what}: ${x.toFixed(1)},${z.toFixed(1)} to ${heir.position.x.toFixed(2)},${heir.position.z.toFixed(2)}`);
				if (hit) say('through something solid');
				if (far > THROWN_MOST + 0.01) say('too far');
				if (Math.abs(heir.position.x) > width / 2 || Math.abs(heir.position.z) > depth / 2) say('out of the room');
				const { x: fx, z: fz } = heir.facing;
				const over = hangs(heir.position.x, heir.position.z, fx, fz);
				// Where it is tight, a toe or an elbow may miss the ground: 1 in 10 of the body's 242 spots.
				if (far > 0 && over > 121) say(`thrown and still mostly in the water, by ${over}`);
				if (over > 24 && fits(x, z)) say(`hangs over the water by ${over}`);
				if (far > 0 && !room.dry(heir.position.x, heir.position.z)) say('into water or a hole');
			}
		}
	}
	room.dispose();
	player.dispose?.();
	expect(wrong).toEqual([]);
});

it('saves the coins where the heir lands, before the fall has even been drawn', async () => {
	const storage = new MemoryStorage();
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'landing', 1);
	const ctx = {
		scene: new Scene(), camera: new PerspectiveCamera(), physics: await createPhysics(), bus, entities, kingdom, debug: new Debug(), run: newRunState(), rng: new Rng(1), options: {},
		time: { inHitStop: false, elapsed: 0, slow: 1 }, settings: { get: () => ({ damageTaken: 1 }) },
	} as unknown as GameContext;
	const player = createPlayerSystem();
	for (const system of [player, createCombatSystem(), createLootSystem()]) system.init(ctx);
	entities.currentRoomId = 'reed-shallows';
	entities.dry = (_x, z) => Math.abs(z) > 1.2;
	bus.emit('run:started', { runId: 'r' } as never);
	bus.emit('room:entered', { roomId: 'reed-shallows', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	ctx.run.pouch = 12;
	bus.emit('enemy:attack', { id: 'e', origin: { x: 0.3, y: 0.6, z: 0 }, direction: { x: -1, y: 0, z: 0 }, radius: 1, damage: 99, knockback: 0 });
	const { x, z } = entities.player!.position;
	expect(Math.abs(z), 'thrown to the bank').toBeGreaterThan(1.2);
	// A page loaded now, with not one step of the fall played.
	const { relics } = new KingdomStore(storage, new EventBus<GameEvents>(), 'landing', 1).get();
	expect(relics.map((r) => [r.coins, r.roomId])).toEqual([[12, 'reed-shallows']]);
	expect(relics[0]!.position.x).toBeCloseTo(x);
	expect(relics[0]!.position.z).toBeCloseTo(z);
});

it('is drawn whole on the bank of the reed shallows, struck down mid-stream', () => {
	const { bus, ctx, entities, heir, player, room } = enter('reed-shallows', 'base');
	physics.world.step();
	bus.emit('run:started', { runId: 'r' } as never);
	heir.teleport({ x: 2, y: 0, z: 6.2 });
	heir.facing.set(1, 0, 0);
	entities.damageables.get('player')!.onDeath!({} as never);
	// Off to one side of the view, where a standing heir is rolled upright.
	ctx.camera.position.set(9, 14, 14);
	ctx.camera.lookAt(9, 0, 5);
	ctx.camera.updateMatrixWorld();
	for (let i = 0; i < 90; i++) {
		player.update!(1 / 60);
		player.frame!(1, 1 / 60);
	}
	const look = ctx.kingdom.get().heir.look ?? lookFor(ctx.kingdom.get().seed, 1, 'young');
	const body = buildHeir(look, { sword: false }).mesh.geometry.getAttribute('position').count;
	heir.object.updateMatrixWorld(true);
	const mesh = heir.object.getObjectByName(`heir-${look.age}`)!.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
	// The sword's points come last. The rest is head, arms, trunk, cape and feet.
	const points = Array.from({ length: body }, (_, i) => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld));
	/** A hand's breadth from the water on every side. */
	const clear = (p: Vector3) => [-0.1, 0.1].every((d) => room.dry(p.x + d, p.z) && room.dry(p.x, p.z + d));
	expect(points.filter((p) => !clear(p))).toEqual([]);
	// A head sunk in the ground is still drawn, and looks further out than it lies.
	expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(-0.1);
	room.dispose();
	player.dispose?.();
});

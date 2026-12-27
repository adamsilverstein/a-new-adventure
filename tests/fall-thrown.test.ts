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
import { PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { createCombatSystem } from '../src/systems/combat';
import { createLootSystem } from '../src/systems/loot';
import { createPlayerSystem } from '../src/systems/player';
import { THROWN_MOST } from '../src/systems/player/fall-way';
import { buildRoom } from '../src/systems/world/build';
import { createMaterials } from '../src/systems/world/materials';
import { ROOMS } from '../src/systems/world/rooms';

/** An heir struck down in water is thrown to the bank (#661): on the real heir, in every room with water, with every door shut that starts shut. */
const mats = createMaterials();
const physics = await createPhysics();
const wetRooms = Object.entries(ROOMS).flatMap(([id, def]) => Object.entries(def.states).filter(([, s]) => s.blocks.some((b) => b.kind === 'water')).map(([state]) => [id, state] as const));

it.each(wetRooms)('is never thrown through a wall, a hedge or a shut door: %s:%s', (id, stateId) => {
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
	const { rapier, world } = physics;
	const solid = groups(Layer.player, Layer.static);
	const at = new rapier.Ball(0.35);
	const still = { x: 0, y: 0, z: 0, w: 1 };
	const wrong: string[] = [];
	const { width, depth } = def.size;
	world.step();
	for (const water of state.blocks.filter((b) => b.kind === 'water')) {
		for (let x = water.x - water.w / 2 + 0.2; x < water.x + water.w / 2; x += 0.9) {
			for (let z = water.z - water.d / 2 + 0.2; z < water.z + water.d / 2; z += 0.9) {
				if (Math.abs(x) > width / 2 - 0.4 || Math.abs(z) > depth / 2 - 0.4) continue;
				// Only where an heir can stand.
				if (world.intersectionWithShape({ x, y: 0.6, z }, still, at, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid)) continue;
				bus.emit('run:started', { runId: 'r' } as never);
				heir.teleport({ x, y: 0, z });
				heir.facing.set(0, 0, -1);
				entities.damageables.get('player')!.onDeath!({} as never);
				const to = { x: heir.position.x - x, z: heir.position.z - z };
				const far = Math.hypot(to.x, to.z);
				if (far === 0) continue;
				const hit = world.castRay(new rapier.Ray({ x, y: 0.4, z }, { x: to.x / far, y: 0, z: to.z / far }), far, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, solid);
				const say = (what: string) => wrong.push(`${what}: ${x.toFixed(1)},${z.toFixed(1)} to ${heir.position.x.toFixed(2)},${heir.position.z.toFixed(2)}`);
				if (hit) say('through something solid');
				if (far > THROWN_MOST + 0.01) say('too far');
				if (Math.abs(heir.position.x) > width / 2 || Math.abs(heir.position.z) > depth / 2) say('out of the room');
				if (!room.dry(heir.position.x, heir.position.z)) say('into water or a hole');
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

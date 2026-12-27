import { PerspectiveCamera, Scene } from 'three';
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
import { describe, expect, it } from 'vitest';
import { createEbbSystem } from '../src/systems/ebb';
import { EBB_ROOMS, onBed, reachOf } from '../src/systems/ebb/rules';
import { createLootSystem } from '../src/systems/loot';
import { createPlayerSystem } from '../src/systems/player';
import { buildRoom } from '../src/systems/world/build';
import { createMaterials } from '../src/systems/world/materials';
import { ROOMS } from '../src/systems/world/rooms';

/** #717: the wave takes the river's own gold, and nobody else's. The real room, river and coins; only the picture is missing. */
const DT = 1 / 60;
const mats = createMaterials();
const places = Object.entries(EBB_ROOMS).flatMap(([id, room]) => Object.keys(room.bank).map((state) => [id, state] as const));

type Coin = { position: { x: number; z: number }; name: string };

async function setup(roomId: string, stateId: string, storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'ebb-coins', 1);
	const physics = await createPhysics();
	const ctx = {
		scene: new Scene(), camera: new PerspectiveCamera(), renderer: { domElement: { addEventListener() {} } }, physics, bus, kingdom,
		time: { inHitStop: false, elapsed: 0, fall: { on: false } }, options: {}, run: newRunState(), entities: new Entities(), rng: new Rng(1), debug: new Debug(),
		settings: { get: () => ({ damageTaken: 1 }) },
		overlay: null,
		input: { move: () => ({ x: 0, y: 0 }), pressed: () => false, held: () => false, heldSeconds: () => 0, heldByMouse: () => false, pressedByMouse: () => false, pointer: { x: 0, y: 0 }, device: 'keyboard' },
	} as unknown as GameContext;
	const def = ROOMS[roomId]!;
	kingdom.room(roomId).stateId = stateId;
	buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: RiverKit }, def, def.states[stateId]!);
	// world/ lays this under a drained river (`river:drained`).
	physics.world.createCollider(physics.rapier.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.5, 0));
	const [heir, ebb, loot] = [createPlayerSystem(), createEbbSystem(), createLootSystem()];
	// As the game does: the river hears of a death or a door before the coins are gathered up.
	for (const s of [heir, ebb, loot]) s.init(ctx);
	ctx.entities.currentRoomId = roomId;
	bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	const player = ctx.entities.player!;
	player.controllable = true;
	const hook: Record<string, unknown> = {};
	ctx.debug.install(hook, {});
	const game = hook.__game as { do(name: string): void; ebb: { phase: string | null; armed: string | null }; loot: { looseValue: number } };
	/** What fell from anyone but the river. */
	let dropped = 0;
	bus.on('loot:dropped', ({ value, sourceId }) => void (/ebb/.test(sourceId) || (dropped += value)));
	const step = () => {
		(ctx.time as { elapsed: number }).elapsed += DT;
		heir.update!(DT);
		ebb.update!(DT);
		loot.update!(DT);
		physics.world.step();
	};
	return {
		bus, ctx, game, kingdom, storage, player, step,
		dropped: () => dropped,
		coins() {
			loot.frame!(1, DT);
			const out: Coin[] = [];
			ctx.scene.traverse((o) => void (o.name === 'loot:coin' && out.push(o)));
			return out;
		},
		until(phase: string | null) {
			for (let i = 0; i < 60 * 40 && game.ebb.phase !== phase; i++) step();
			expect(game.ebb.phase).toBe(phase);
		},
		/** The bed bare, and the heir on the lawn, too far from it to pick anything up. */
		async open() {
			game.do('armEbb');
			for (let i = 0; i < 400 && !game.ebb.armed; i++) await new Promise((r) => setTimeout(r, 5));
			for (let i = 0; i < 4; i++) ebb.frame!(1, DT);
			player.teleport({ x: 0, y: 0, z: 5 });
			game.do('startEbb');
			this.until('open');
		},
	};
}
type Game = Awaited<ReturnType<typeof setup>>;

describe.each(places)('coins on the bed of %s, %s', (roomId, stateId) => {
	const reach = reachOf(roomId, stateId)!;
	const at = (x: number) => ({ x, y: 0.8, z: (reach.z0 + reach.z1) / 2 });

	/** Each way coins that aren't the river's come to lie there. */
	const ways: [string, (g: Game) => void][] = [
		['won back from the thief', (g) => {
			g.kingdom.update((s) => void s.relics.push({ id: 'taken', roomId, position: { x: 0, y: 0, z: 0 }, coins: 100, generation: 0, heirName: 'Aldric' }));
			g.bus.emit('grudge:beaten', { name: 'Grit', heirName: 'Aldric', fromGeneration: 0, relicId: 'taken', roomId, position: at(-2) });
		}],
		['from an enemy', (g) => g.bus.emit('enemy:died', { id: `${roomId}:e1`, kind: 'rusher', roomId, position: at(1) })],
		['from a pot', (g) => g.bus.emit('breakable:smashed', { id: `${roomId}:some-pot`, kind: 'pot', roomId, position: at(-4), direction: { x: 1, y: 0, z: 0 } })],
		['knocked out of the heir', (g) => {
			g.ctx.run.pouch = 40;
			const was = { ...g.player.position };
			g.player.teleport({ ...at(0), y: 0 });
			g.bus.emit('player:damaged', { hearts: 2, position: at(0), sourceId: 'x' } as GameEvents['player:damaged']);
			g.player.teleport({ x: was.x, y: 0, z: was.z });
		}],
		["from a traveller's purse or a runaway's chest", (g) => g.bus.emit('loot:give', { value: 30, position: at(3), sourceId: 'runaway' })],
	];
	const all: [string, (g: Game) => void] = ['of every kind', (g) => ways.forEach(([, fall]) => fall(g))];

	it.each([...ways, all])('lie on the bank once the wave has gone by: %s', async (_, fall) => {
		const g = await setup(roomId, stateId);
		await g.open();
		expect(g.game.loot.looseValue).toBeGreaterThan(0);
		fall(g);
		expect(g.dropped()).toBeGreaterThan(0);
		g.until(null);
		for (let i = 0; i < 60; i++) g.step();
		// All of them, and none of the river's.
		expect(g.game.loot.looseValue).toBe(g.dropped());
		for (const { position } of g.coins()) {
			expect(onBed(position, reach), `${position.x.toFixed(2)}, ${position.z.toFixed(2)}`).toBe(false);
			expect(position.z).toBeGreaterThan(reach.z1);
			expect(position.z).toBeLessThan(reach.z1 + 4);
		}
	});

	it.each(['open', 'roar', 'wave'])("come along when the heir leaves, and the river's stay: %s", async (phase) => {
		const g = await setup(roomId, stateId);
		await g.open();
		g.bus.emit('chest:opened', { chestId: 'ebb-wreck', kind: 'normal', roomId, position: at(4.4) });
		all[1](g);
		g.until(phase);
		for (let i = 0; i < 30; i++) g.step();
		const had = g.ctx.run.pouch;
		g.bus.emit('room:exited', { roomId });
		expect(g.ctx.run.pouch - had).toBe(g.dropped());
	});

	it('are left for the next heir when this one falls', async () => {
		const g = await setup(roomId, stateId);
		await g.open();
		all[1](g);
		for (let i = 0; i < 30; i++) g.step();
		const had = g.ctx.run.pouch;
		g.bus.emit('player:died', { position: g.player.position, roomId, sourceId: 'x' });
		expect(g.kingdom.get().relics.map((r) => r.coins)).toEqual([had + g.dropped()]);
	});

	it("are in the pouch a reload leaves behind, and the river's are not", async () => {
		const g = await setup(roomId, stateId);
		await g.open();
		g.bus.emit('chest:opened', { chestId: 'ebb-wreck', kind: 'normal', roomId, position: at(4.4) });
		all[1](g);
		for (let i = 0; i < 30; i++) g.step();
		const had = g.ctx.run.pouch;
		g.kingdom.save();
		const { kingdom } = await setup(roomId, stateId, g.storage);
		expect(kingdom.get().relics.map((r) => r.coins)).toEqual([had + g.dropped()]);
	});
});

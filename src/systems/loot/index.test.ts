import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { noMods } from '@core/types';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createLootSystem } from '.';
import { ROOMS } from '../world/rooms';
import { MAGNET } from './tuning';

const DT = 1 / 60;

/** Pass the previous storage to simulate a page reload. */
async function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const physics = await createPhysics();
	// A plain floor: top face at y = 0.
	physics.world.createCollider(physics.rapier.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0));
	const entities = new Entities();
	const position = new Vector3(0, 0, 0);
	const player = { position, facing: new Vector3(1, 0, 0), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	entities.player = player;
	const kingdom = new KingdomStore(storage, bus, 'loot-test', 1);
	const ctx = {
		scene: new Scene(),
		camera: new PerspectiveCamera(),
		physics,
		bus,
		kingdom,
		run: newRunState(),
		entities,
		rng: new Rng(1),
		debug: new Debug(),
	} as unknown as GameContext;
	const loot = createLootSystem();
	loot.init(ctx);
	const events: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => events.push({ type, payload }));
	const step = (n: number) => {
		for (let i = 0; i < n; i++) {
			loot.update!(DT);
			physics.world.step();
		}
		loot.frame!(0, n * DT);
	};
	const enter = (roomId: string) => {
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	};
	const of = <K extends keyof GameEvents>(type: K) => events.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const hook: Record<string, unknown> = {};
	ctx.debug.install(hook, {});
	const act = (name: string, ...args: unknown[]) => (hook.__game as { do(n: string, ...a: unknown[]): unknown }).do(name, ...args);
	const state = () => ctx.debug.snapshot().loot as { coins: number; looseValue: number; relics: string[] };
	return { ctx, bus, kingdom, storage, player, position, step, enter, of, state, act };
}

const village = ROOMS.village.states.base;
const pot = village.props.find((p) => p.kind === 'pot')!;
const bankProp = village.props.find((p) => p.kind === 'bank')!;

describe('loot', () => {
	it('sprays coins from a smashed pot and magnets them into the pouch', async () => {
		const { bus, ctx, position, step, enter, of, state } = await setup();
		enter('village');
		position.set(pot.x - 1, 0, pot.z);
		bus.emit('breakable:smashed', { id: `village:${pot.id}`, kind: 'pot', roomId: 'village', position: { x: pot.x, y: 0.4, z: pot.z }, direction: { x: 1, y: 0, z: 0 } });

		expect(of('loot:dropped')).toEqual([expect.objectContaining({ value: pot.loot, sourceId: `village:${pot.id}` })]);
		// Not instant: the coins fly first.
		expect(ctx.run.pouch).toBe(0);
		expect(state().coins).toBe(pot.loot);

		step(90);
		expect(ctx.run.pouch).toBe(pot.loot);
		expect(state().coins).toBe(0);
		const picks = of('loot:picked');
		expect(picks.at(-1)!.pouch).toBe(pot.loot);
		// Pickup positions are where the coin was, near the heir's body.
		for (const p of picks) expect(Math.hypot(p.position.x - position.x, p.position.z - position.z)).toBeLessThan(1.5);
	});

	it('leaves coins out of magnet range lying on the floor', async () => {
		const { bus, ctx, position, step, enter, state } = await setup();
		enter('village');
		position.set(-30, 0, 0);
		bus.emit('enemy:died', { id: 'village:e1', kind: 'rusher', roomId: 'village', position: { x: 0, y: 0.85, z: 0 } });
		step(120);
		expect(ctx.run.pouch).toBe(0);
		expect(state().looseValue).toBe(4);
		position.set(0.5, 0, 0);
		step(60);
		expect(ctx.run.pouch).toBe(4);
	});

	it('widens the magnet by the lodestone\'s magnetRadius from magic:changed', async () => {
		const { bus, ctx, position, step, enter } = await setup();
		enter('village');
		position.set(MAGNET.radius * 2, 0, 0);
		bus.emit('enemy:died', { id: 'village:e1', kind: 'rusher', roomId: 'village', position: { x: 0, y: 0.85, z: 0 } });
		step(120);
		expect(ctx.run.pouch).toBe(0);
		bus.emit('magic:changed', { items: ['lodestone'], stacks: { lodestone: 1 }, mods: { ...noMods(), magnetRadius: 3 } });
		step(120);
		expect(ctx.run.pouch).toBe(4);
	});

	it('pays one coin per swarm critter, so a swarm is worth about a rusher', async () => {
		const { bus, step, enter, state, position } = await setup();
		enter('village');
		position.set(-30, 0, 0);
		for (let i = 0; i < 8; i++) bus.emit('enemy:died', { id: `village:s.${i}`, kind: 'swarm', roomId: 'village', position: { x: i * 0.3, y: 0.75, z: 0 } });
		step(120);
		expect(state().looseValue).toBe(8);
	});

	it('drops no coins for a slain guardian', async () => {
		const { bus, step, enter, state, of } = await setup();
		enter('village');
		for (const kind of ['old-stag', 'fawn']) bus.emit('enemy:died', { id: `village:${kind}`, kind, roomId: 'village', position: { x: 0, y: 1, z: 0 } });
		step(30);
		expect(of('loot:dropped')).toEqual([]);
		expect(state().looseValue).toBe(0);
	});

	it('does not collect for a dead heir', async () => {
		const { ctx, player, step, enter, act } = await setup();
		enter('village');
		player.controllable = false;
		act('dropLoot', 5);
		step(90);
		expect(ctx.run.pouch).toBe(0);
	});

	it('drops chest loot but leaves the inherited chest to generation/', async () => {
		const { bus, of, enter } = await setup();
		enter('village');
		bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		expect(of('loot:dropped')).toEqual([]);
		bus.emit('chest:opened', { chestId: 'nowhere', kind: 'hidden', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		expect(of('loot:dropped')[0].value).toBe(25);
	});

	it('banks the pouch at the village bank and saves it', async () => {
		const { ctx, kingdom, storage, enter, of } = await setup();
		enter('village');
		const spot = ctx.entities.interactables.get('village:bank')!;
		expect(spot.position()).toEqual({ x: bankProp.x, y: 0, z: bankProp.z });
		// Usable with an empty pouch too, so the box always carries its label; nothing is banked.
		expect(spot.enabled()).toBe(true);
		expect(spot.labelled).toBe(true);
		spot.interact();
		expect(of('loot:banked')).toEqual([]);
		ctx.run.pouch = 17;
		spot.interact();
		expect(ctx.run.pouch).toBe(0);
		expect(kingdom.get().bank).toBe(17);
		expect(of('loot:banked')).toEqual([{ amount: 17, bankTotal: 17 }]);
		expect(JSON.parse(storage.getItem('ana:kingdom:loot-test')!).bank).toBe(17);
	});

	it('has no bank outside the village', async () => {
		const { ctx, enter } = await setup();
		enter('village');
		ctx.bus.emit('room:exited', { roomId: 'village' });
		enter('pot-corridor');
		expect(ctx.entities.interactables.get('village:bank')).toBeUndefined();
		expect(ctx.entities.interactables.all().some((i) => i.prompt === 'prompt.bank')).toBe(false);
	});

	it('spills part of the pouch on a hit, and none on the lethal one', async () => {
		const { bus, ctx, enter, of, step, state } = await setup();
		enter('village');
		ctx.run.pouch = 40;
		bus.emit('player:damaged', { amount: 1, hearts: 2, maxHearts: 3, sourceId: 'e', position: { x: 0, y: 0.85, z: 0 } });
		expect(ctx.run.pouch).toBe(34);
		expect(of('loot:dropped').at(-1)).toMatchObject({ value: 6, sourceId: 'pouch' });
		step(150);
		// Spilled coins can be won back: nothing vanishes.
		expect(ctx.run.pouch).toBeGreaterThan(34);
		expect(ctx.run.pouch + state().looseValue).toBe(40);
		const before = ctx.run.pouch;
		bus.emit('player:damaged', { amount: 1, hearts: 0, maxHearts: 3, sourceId: 'e', position: { x: 0, y: 0.85, z: 0 } });
		expect(ctx.run.pouch).toBe(before);
	});

	it('puts coins still loose at death into the relic', async () => {
		const { bus, ctx, kingdom, enter, state } = await setup();
		enter('village');
		ctx.run.pouch = 40;
		bus.emit('player:damaged', { amount: 1, hearts: 1, maxHearts: 3, sourceId: 'e', position: { x: 0, y: 0.85, z: 0 } });
		expect(state().looseValue).toBe(6);
		bus.emit('player:died', { position: { x: 0, y: 0.85, z: 0 }, roomId: 'village', sourceId: 'e' });
		expect(kingdom.get().relics[0].coins).toBe(40);
		expect(state().coins).toBe(0);
	});

	it('leaves the pouch as a relic that only the next heir can recover', async () => {
		const { bus, ctx, kingdom, position, step, enter, of, state } = await setup();
		enter('pot-corridor');
		position.set(2, 0, 1);
		ctx.run.pouch = 23;
		bus.emit('player:died', { position: { x: 9, y: 0.85, z: 9 }, roomId: 'pot-corridor', sourceId: 'e' });

		expect(ctx.run.pouch).toBe(0);
		const relics = kingdom.get().relics;
		expect(relics).toEqual([{ id: 'relic-1', roomId: 'pot-corridor', position: { x: 2, y: 0, z: 1 }, coins: 23, generation: 1, heirName: 'Aldric' }]);
		expect(of('relic:dropped')).toEqual([{ relicId: 'relic-1', roomId: 'pot-corridor', position: { x: 2, y: 0, z: 1 }, coins: 23 }]);
		expect(state().relics).toEqual(['relic-1']);
		// The fallen heir is standing on it: nothing happens.
		step(10);
		expect(of('relic:recovered')).toEqual([]);

		// Next generation, back in that room.
		kingdom.update((s) => (s.generation = 2));
		bus.emit('room:exited', { roomId: 'pot-corridor' });
		expect(state().relics).toEqual([]);
		position.set(-3, 0, 0);
		enter('pot-corridor');
		expect(state().relics).toEqual(['relic-1']);
		step(10);
		expect(of('relic:recovered')).toEqual([]);
		position.set(2.5, 0, 1);
		step(2);
		expect(of('relic:recovered')).toEqual([{ relicId: 'relic-1', roomId: 'pot-corridor', coins: 23, fromGeneration: 1 }]);
		expect(kingdom.get().relics).toEqual([]);
		// The coins still have to be carried home.
		step(120);
		expect(ctx.run.pouch).toBe(23);
		expect(kingdom.get().bank).toBe(0);
	});

	it('drops no relic for an empty pouch and clears loose coins on leaving a room', async () => {
		const { bus, ctx, kingdom, position, enter, state, act } = await setup();
		enter('village');
		position.set(-30, 0, 0);
		bus.emit('player:died', { position: { x: 0, y: 0.85, z: 0 }, roomId: 'village', sourceId: 'e' });
		expect(kingdom.get().relics).toEqual([]);
		act('dropLoot', 5, 0, 0);
		expect(state().coins).toBe(5);
		bus.emit('room:exited', { roomId: 'village' });
		expect(state().coins).toBe(0);
		// Swept into the pouch rather than lost.
		expect(ctx.run.pouch).toBe(5);
		expect(ctx.physics.world.bodies.len()).toBe(0);
	});

	describe('a reload mid-run (QA P5)', () => {
		it('leaves the pouch where the heir last stood, for the same heir to recover', async () => {
			const first = await setup();
			first.enter('pot-corridor');
			first.position.set(3, 0, -1);
			first.ctx.run.pouch = 36;
			first.step(1);
			// Any checkpoint save carries the pouch; the tab then closes without another.
			first.kingdom.save();
			first.position.set(5, 0, 0);

			const second = await setup(first.storage);
			expect(second.kingdom.get().relics).toEqual([{ id: 'relic-1-left', roomId: 'pot-corridor', position: { x: 3, y: 0, z: -1 }, coins: 36, generation: 1, heirName: 'Aldric' }]);
			expect(second.ctx.run.pouch).toBe(0);
			// Saved at once, so a second reload doesn't duplicate or lose it.
			const third = await setup(first.storage);
			expect(third.kingdom.get().relics.map((r) => r.id)).toEqual(['relic-1-left']);

			second.position.set(-4, 0, 0);
			second.enter('pot-corridor');
			expect(second.state().relics).toEqual(['relic-1-left']);
			// Same generation: it was a reload, not a death, so this heir may take it back.
			second.position.set(3, 0, -1);
			second.step(2);
			expect(second.of('relic:recovered')).toEqual([{ relicId: 'relic-1-left', roomId: 'pot-corridor', coins: 36, fromGeneration: 1 }]);
			second.step(120);
			expect(second.ctx.run.pouch).toBe(36);
		});

		it('moves a carried pouch to the new room as soon as the heir walks in', async () => {
			const first = await setup();
			first.enter('village');
			first.ctx.run.pouch = 10;
			first.step(1);
			first.bus.emit('room:exited', { roomId: 'village' });
			first.bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: 'village', doorId: 'west', spawn: { x: -8, y: 0, z: 1 } });
			// The room-entry checkpoint, before any step runs.
			first.kingdom.save();
			const second = await setup(first.storage);
			expect(second.kingdom.get().relics).toMatchObject([{ roomId: 'pot-corridor', position: { x: -8, y: 0, z: 1 }, coins: 10 }]);
		});

		it('leaves only the death relic when the heir died before the reload', async () => {
			const first = await setup();
			first.enter('village');
			first.ctx.run.pouch = 12;
			first.step(1);
			first.bus.emit('player:died', { position: { x: 0, y: 0.85, z: 0 }, roomId: 'village', sourceId: 'e' });
			const second = await setup(first.storage);
			expect(second.kingdom.get().relics.map((r) => r.id)).toEqual(['relic-1']);
		});

		it('leaves nothing after banking or with an empty pouch', async () => {
			const first = await setup();
			first.enter('village');
			first.ctx.run.pouch = 9;
			first.step(1);
			first.ctx.entities.interactables.get('village:bank')!.interact();
			const second = await setup(first.storage);
			expect(second.kingdom.get().relics).toEqual([]);
			expect(second.kingdom.get().bank).toBe(9);
		});

		it('drops the pouch on a kingdom reset instead of carrying it into the new kingdom', async () => {
			const first = await setup();
			first.enter('village');
			first.ctx.run.pouch = 20;
			first.step(1);
			first.kingdom.reset();
			expect(first.ctx.run.pouch).toBe(0);
			first.step(1);
			first.kingdom.save();
			const second = await setup(first.storage);
			expect(second.kingdom.get().relics).toEqual([]);
		});
	});
});

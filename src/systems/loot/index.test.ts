import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { Fall } from '@core/fall';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { lifeOf } from '@core/life';
import { MemoryStorage } from '@core/storage';
import { noMods } from '@core/types';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createLootSystem } from '.';
import { ROOMS } from '../world/rooms';
import { enemyLoot, MAGNET } from './tuning';

const DT = 1 / 60;

/** Pass the previous storage to simulate a page reload. */
async function setup(storage = new MemoryStorage(), resume = false) {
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
		time: { fall: new Fall() },
		options: { resume },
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

describe('an heir who stays home (#589)', () => {
	it('banks the pouch and any coins still loose, and says nothing when there are none', async () => {
		const { bus, ctx, kingdom, enter, of, state } = await setup();
		enter('village');
		bus.emit('bank:request', {});
		expect(of('loot:banked')).toEqual([]);
		ctx.run.pouch = 7;
		bus.emit('breakable:smashed', { id: `village:${pot.id}`, kind: 'pot', roomId: 'village', position: { x: pot.x, y: 0.4, z: pot.z }, direction: { x: 1, y: 0, z: 0 } });
		bus.emit('bank:request', {});
		expect(of('loot:banked')).toEqual([{ amount: 7 + pot.loot!, bankTotal: 7 + pot.loot! }]);
		expect(kingdom.get().bank).toBe(7 + pot.loot!);
		expect(ctx.run.pouch).toBe(0);
		expect(state().looseValue).toBe(0);
	});
});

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

	it('pays half for an enemy rising danger added (#569)', async () => {
		const { bus, step, enter, state, position } = await setup();
		enter('mill-race');
		position.set(-30, 0, 0);
		const at = { x: 0, y: 0.85, z: 0 };
		bus.emit('enemy:died', { id: 'mill-race:danger-1', kind: 'rusher', roomId: 'mill-race', position: at });
		bus.emit('enemy:died', { id: 'mill-race:danger-2.0', kind: 'swarm', roomId: 'mill-race', position: at });
		step(60);
		expect(state().looseValue).toBe(2);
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

	it('never offers to take coins where anything else is in reach, the chest above all (#700)', async () => {
		const { ctx, position, enter, kingdom } = await setup();
		enter('village');
		const own = new Set(['village:give-house', 'village:give-lamps', 'village:bank']);
		// The rest of the village's things to use, each in reach from as far as any here is.
		const REACH = 1.8;
		const WAYSTONE = { x: -3.3, z: -2.3 };
		const others = [...village.props.filter((p) => p.kind === 'inherited-chest' || p.kind === 'house'), WAYSTONE, ...(village.npcs ?? [])];
		others.forEach((at, i) => ctx.entities.interactables.add({ id: `village:other-${i}`, roomId: 'village', radius: REACH, prompt: '', position: () => ({ x: at.x, y: 0, z: at.z }), enabled: () => true, interact: () => {} }));
		for (const given of [0, 150]) {
			kingdom.update((s) => (s.given = given));
			let offered = 0;
			for (let x = -14; x <= 14; x += 0.2) for (let z = -9; z <= 9; z += 0.2) {
				position.set(x, 0, z);
				const near = ctx.entities.interactables.all().filter((i) => i.enabled() && Math.hypot(i.position().x - x, i.position().z - z) <= i.radius);
				if (!near.some((i) => i.id.includes(':give-'))) continue;
				offered++;
				expect(near.filter((i) => !own.has(i.id) || i.id === 'village:bank'), `${x}, ${z}`).toEqual([]);
			}
			// There is still plenty of room left to give from.
			expect(offered).toBeGreaterThan(20);
		}
	});

	it('gives banked coins to the village in one press, saved at once (#700)', async () => {
		const { ctx, kingdom, storage, enter, of } = await setup();
		enter('village');
		const house = ctx.entities.interactables.get('village:give-house')!;
		const lamps = ctx.entities.interactables.get('village:give-lamps')!;
		expect([house.prompt, house.enabled(), lamps.enabled()]).toEqual(['prompt.give.house.none', true, false]);
		house.interact();
		expect(of('village:given')).toEqual([]);

		kingdom.update((s) => (s.bank = 170));
		expect([house.prompt, house.promptParams]).toEqual(['prompt.give.house', { coins: 150 }]);
		house.interact();
		expect(of('village:given')).toEqual([{ amount: 150, given: 150, firstMs: 420, landMs: expect.any(Number) }]);
		expect([house.enabled(), lamps.enabled()]).toEqual([false, true]);
		// One project an heir (#749): the lamps are the next one's.
		lamps.interact();
		expect([lamps.prompt, kingdom.get().bank]).toEqual(['prompt.give.next', 20]);
		const again = await setup(storage);
		expect([again.kingdom.get().bank, again.kingdom.get().given]).toEqual([20, 150]);
		again.enter('village');
		const later = again.ctx.entities.interactables.get('village:give-lamps')!;
		expect(later.prompt).toBe('prompt.give.next');
		again.kingdom.update((s) => (s.generation = 2));
		expect([later.prompt, later.promptParams]).toEqual(['prompt.give.lamps', { coins: 20 }]);
	});

	it('takes no savings while the ancestor’s letter hides the sign (#726)', async () => {
		const { ctx, bus, kingdom, enter } = await setup();
		enter('village');
		kingdom.update((s) => (s.bank = 170));
		const house = ctx.entities.interactables.get('village:give-house')!;
		bus.emit('doorstep:stage', { stage: 'letter' });
		expect([house.enabled(), ctx.entities.interactables.get('village:bank')!.enabled()]).toEqual([false, true]);
		bus.emit('doorstep:stage', { stage: 'line' });
		expect(house.enabled()).toBe(true);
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

	it('saves a relic from a bare river bed on the bank, also when the killer has the coins', async () => {
		const { bus, ctx, kingdom, position, enter, state } = await setup();
		ctx.entities.washed = ({ x }) => ({ x: x - 4, z: -2 });
		ctx.entities.ground = () => -0.7;
		enter('willow-gate');
		position.set(0, 0, -5);
		ctx.run.pouch = 9;
		bus.emit('player:died', { position: { x: 0, y: 0, z: -5 }, roomId: 'willow-gate', sourceId: 'e' });
		const [first] = kingdom.get().relics;
		expect(first).toMatchObject({ coins: 9, position: { x: -4, y: 0, z: -2 } });
		// Drawn beside the body while the fall is watched.
		expect(ctx.scene.getObjectByName(`loot:relic:${first!.id}`)!.position).toMatchObject({ x: 0, y: -0.7, z: -5 });

		// The next one's killer takes the cape and the coins: no marker, until the grudge ends some other way.
		kingdom.update((s) => {
			s.generation = 2;
			s.grudge = { generation: 2, relicId: null } as unknown as NonNullable<typeof s.grudge>;
		});
		ctx.run.pouch = 5;
		bus.emit('player:died', { position: { x: 0, y: 0, z: -5 }, roomId: 'willow-gate', sourceId: 'e' });
		const second = kingdom.get().relics.at(-1)!;
		expect(second).toMatchObject({ coins: 5, position: { x: -4, y: 0, z: -2 } });
		expect(state().relics).toEqual([first!.id]);
		bus.emit('room:exited', { roomId: 'willow-gate' });
		ctx.entities.washed = ctx.entities.ground = null;
		kingdom.update((s) => void delete s.grudge);
		enter('willow-gate');
		expect(state().relics).toEqual([first!.id, second.id]);
		expect(ctx.scene.getObjectByName(`loot:relic:${second.id}`)!.position).toMatchObject({ x: -4, y: 0, z: -2 });
	});

	it.each([23, 0])("adds the coins of a troll slain after the fall to the heir's pile (%i carried)", async (pouch) => {
		const { bus, ctx, kingdom, position, enter, of, state } = await setup();
		enter('ruined-bridge');
		position.set(1, 0, 2);
		ctx.run.pouch = pouch;
		bus.emit('player:died', { position: { x: 1, y: 0.85, z: 2 }, roomId: 'ruined-bridge', sourceId: 'ruined-bridge:troll' });
		const slay = () => bus.emit('enemy:died', { id: 'ruined-bridge:troll', kind: 'troll', roomId: 'ruined-bridge', position: { x: 0, y: 1, z: 0 } });
		slay();
		const own = enemyLoot('troll', false);
		expect(own).toBeGreaterThan(0);
		expect(kingdom.get().relics).toMatchObject([{ coins: pouch + own, position: { x: 1, y: 0, z: 2 }, generation: 1 }]);
		expect(state()).toMatchObject({ coins: 0, relics: ['relic-1'] });
		expect(of('relic:dropped').at(-1)).toMatchObject({ relicId: 'relic-1', coins: pouch + own });
		// With the next heir on the card it is nobody's any more.
		kingdom.update((s) => void (s.generation = 2));
		slay();
		expect(kingdom.get().relics).toMatchObject([{ coins: pouch + own }]);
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
		// The fallen heir is standing on it: nothing happens. Its light would stand across the close-up of them.
		const lit = () => ctx.scene.getObjectByName('loot:relic:beam')!.visible;
		ctx.time.fall.start();
		step(10);
		expect(lit()).toBe(false);
		expect(of('relic:recovered')).toEqual([]);

		// Next generation, back in that room.
		kingdom.update((s) => (s.generation = 2));
		bus.emit('room:exited', { roomId: 'pot-corridor' });
		expect(state().relics).toEqual([]);
		ctx.time.fall.wake();
		position.set(-3, 0, 0);
		enter('pot-corridor');
		expect(state().relics).toEqual(['relic-1']);
		step(10);
		expect(lit()).toBe(true);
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
		it('gives the pouch back to an heir who comes back to where they were (#830), and leaves it there if they can\'t', async () => {
			const first = await setup();
			first.enter('pot-corridor');
			first.position.set(3, 0, -1);
			first.ctx.run.pouch = 36;
			first.step(1);
			const at = { roomId: 'pot-corridor', doorId: null, x: 0, z: 0 };
			Object.assign(lifeOf(first.kingdom), { at, hearts: 2, begun: true });
			first.kingdom.save();

			const second = await setup(first.storage, true);
			// The title is up: nothing has started, and nothing is lost.
			second.step(5);
			second.kingdom.save();
			second.bus.emit('run:started', { runId: 'g1-r1', generation: 1, heirName: 'Aldric', resumed: { roomId: 'pot-corridor', doorId: null, at, hearts: 2 } });
			expect(second.ctx.run.pouch).toBe(36);
			expect(second.kingdom.get().relics).toEqual([]);

			second.bus.emit('run:astray', { roomId: 'pot-corridor' });
			expect(second.ctx.run.pouch).toBe(0);
			expect(second.kingdom.get().relics).toMatchObject([{ roomId: 'pot-corridor', coins: 36 }]);
		});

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

		it('leaves out the river\'s own coins, on its bed and once it has taken them', async () => {
			const { bus, kingdom, position, step, enter, state } = await setup();
			enter('willow-gate');
			position.set(8, 0, 4);
			const bed = { x0: -10, x1: 10, z0: -9, z1: -3 };
			bus.emit('river:drained', { roomId: 'willow-gate', drained: true, bed, gold: ['river'] });
			const strew = (sourceId: string, value: number, z: number) => bus.emit('loot:strew', { sourceId, settle: 0, piles: [{ position: { x: 0, y: 0, z }, value }] });
			const carried = () => kingdom.slice<{ carried: { coins: number } | null }>('loot', () => ({ carried: null })).carried;
			// The river's own on its bed is nobody's yet; on the bank it is the heir's to pick up.
			strew('river', 4, -5);
			step(5);
			expect(carried()).toBeNull();
			strew('river', 2, 0);
			strew('someone', 1, -5);
			step(5);
			expect(carried()?.coins).toBe(3);
			bus.emit('loot:wash', bed);
			expect(state().looseValue).toBe(3);
			expect(carried()?.coins).toBe(3);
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

	describe('pouch:spend (the toll)', () => {
		const answers = (of: Awaited<ReturnType<typeof setup>>['of']) => [
			...of('pouch:spent').map((p) => ({ answer: 'spent', ...p })),
			...of('pouch:refused').map((p) => ({ answer: 'refused', ...p })),
		];

		it('takes the coins and answers pouch:spent at once, before the emit returns', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 45;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(15);
			expect(answers(of)).toEqual([{ answer: 'spent', requestId: 'toll-1', coins: 30, reason: 'toll', pouch: 15 }]);
		});

		it('spends the whole pouch when it is exactly enough', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 30;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(0);
			expect(of('pouch:spent')).toEqual([{ requestId: 'toll-1', coins: 30, reason: 'toll', pouch: 0 }]);
		});

		it('refuses a short pouch and takes nothing, not even part of it', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 29;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(29);
			expect(answers(of)).toEqual([{ answer: 'refused', requestId: 'toll-1', coins: 30, reason: 'toll', pouch: 29 }]);
		});

		it('counts only the pouch, not coins still loose on the floor', async () => {
			const { bus, ctx, position, enter, of, act, state } = await setup();
			enter('village');
			position.set(-30, 0, 0);
			ctx.run.pouch = 25;
			act('dropLoot', 10, 0, 0);
			expect(state().looseValue).toBe(10);
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(of('pouch:refused')).toEqual([{ requestId: 'toll-1', coins: 30, reason: 'toll', pouch: 25 }]);
			expect(state().looseValue).toBe(10);
		});

		it('refuses an amount that is not a whole number of coins', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 50;
			for (const [i, coins] of [0, -3, 2.5].entries()) bus.emit('pouch:spend', { requestId: `bad-${i}`, coins, reason: 'toll' });
			expect(ctx.run.pouch).toBe(50);
			expect(of('pouch:refused').map((p) => p.requestId)).toEqual(['bad-0', 'bad-1', 'bad-2']);
			expect(of('pouch:spent')).toEqual([]);
		});

		it('ignores a repeat of a requestId that already paid, so a double press cannot pay twice', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 70;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(40);
			expect(answers(of).map((a) => a.requestId)).toEqual(['toll-1']);

		});

		it('answers a retry of a refused requestId, and pays once the pouch covers it', async () => {
			const { bus, ctx, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 20;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(20);
			ctx.run.pouch = 40;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(ctx.run.pouch).toBe(10);
			expect(answers(of).map((a) => `${a.requestId}:${a.answer}`)).toEqual(['toll-1:spent', 'toll-1:refused']);
		});

		it('forgets paid ids on a kingdom reset, so a new kingdom may reuse them', async () => {
			const { bus, ctx, kingdom, enter, of } = await setup();
			enter('village');
			ctx.run.pouch = 30;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			kingdom.reset();
			enter('village');
			ctx.run.pouch = 30;
			bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			expect(of('pouch:spent')).toHaveLength(2);
		});

		it('updates the carried pouch before answering, so a save on pouch:spent cannot hand the toll back on reload', async () => {
			const first = await setup();
			first.enter('pot-corridor');
			first.position.set(3, 0, -1);
			first.ctx.run.pouch = 45;
			first.step(1);
			// As guardian/ might: record the payment and save, in the answer's handler.
			first.bus.on('pouch:spent', () => first.kingdom.save());
			first.bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });

			const second = await setup(first.storage);
			expect(second.kingdom.get().relics.map((r) => r.coins)).toEqual([15]);
		});

		it('leaves nothing to carry after spending the whole pouch', async () => {
			const first = await setup();
			first.enter('pot-corridor');
			first.ctx.run.pouch = 30;
			first.step(1);
			first.bus.on('pouch:spent', () => first.kingdom.save());
			first.bus.emit('pouch:spend', { requestId: 'toll-1', coins: 30, reason: 'toll' });
			const second = await setup(first.storage);
			expect(second.kingdom.get().relics).toEqual([]);
		});

		it('has a debug action that returns the answer', async () => {
			const { ctx, enter, act } = await setup();
			enter('village');
			ctx.run.pouch = 12;
			expect(act('spend', 30)).toBe('pouch:refused');
			expect(act('spend', 10, 'test')).toBe('pouch:spent');
			expect(ctx.run.pouch).toBe(2);
		});
	});

	describe('relicBonus', () => {
		/** magic/'s mods for `copies` ferryman's coins: +0.25 for the first, each copy after worth 0.6 of the one before. */
		const ferrymans = (copies: number) => {
			const stacks: Record<string, number> = copies > 0 ? { 'ferrymans-coin': copies } : {};
			return { items: Object.keys(stacks), stacks, mods: { ...noMods(), relicBonus: 1 + (0.25 * (1 - 0.6 ** copies)) / (1 - 0.6) } };
		};

		/** A 40-coin death relic in pot-corridor, then the next heir walking onto it with `copies` ferryman's coins. */
		async function recover(copies: number) {
			const s = await setup();
			s.enter('pot-corridor');
			s.position.set(2, 0, 1);
			s.ctx.run.pouch = 40;
			s.bus.emit('player:died', { position: { x: 2, y: 0.85, z: 1 }, roomId: 'pot-corridor', sourceId: 'e' });
			s.kingdom.update((k) => (k.generation = 2));
			s.bus.emit('room:exited', { roomId: 'pot-corridor' });
			s.bus.emit('magic:changed', ferrymans(copies));
			s.position.set(-3, 0, 0);
			s.enter('pot-corridor');
			s.position.set(2, 0, 1);
			s.step(2);
			s.step(150);
			return s;
		}

		it('pays a recovered relic as it was with no ferryman\'s coin', async () => {
			const { ctx, of } = await recover(0);
			expect(ctx.run.pouch).toBe(40);
			expect(of('loot:dropped').at(-1)).toMatchObject({ sourceId: 'relic-1', value: 40 });
		});

		it('pays 25% more with one ferryman\'s coin, and still has to be carried home', async () => {
			const { ctx, kingdom, of } = await recover(1);
			expect(ctx.run.pouch).toBe(50);
			expect(kingdom.get().bank).toBe(0);
			expect(of('loot:dropped').at(-1)).toMatchObject({ sourceId: 'relic-1', value: 50 });
			// The event and the family tree record what the fallen heir left, not the bonus.
			expect(of('relic:recovered')).toEqual([{ relicId: 'relic-1', roomId: 'pot-corridor', coins: 40, fromGeneration: 1 }]);
		});

		it('stacks by the 0.6 curve: a second coin adds 15%, not 25%', async () => {
			expect(ferrymans(2).mods.relicBonus).toBeCloseTo(1.4);
			const { ctx } = await recover(2);
			expect(ctx.run.pouch).toBe(56);
		});

		it('pays a reload\'s own pouch back as it was: the bonus is for where an heir fell', async () => {
			const first = await setup();
			first.enter('pot-corridor');
			first.position.set(3, 0, -1);
			first.ctx.run.pouch = 36;
			first.step(1);
			first.kingdom.save();

			const second = await setup(first.storage);
			second.bus.emit('magic:changed', ferrymans(1));
			second.position.set(-4, 0, 0);
			second.enter('pot-corridor');
			second.position.set(3, 0, -1);
			second.step(2);
			second.step(150);
			expect(second.ctx.run.pouch).toBe(36);
		});

		it('drops back to no bonus on a kingdom reset', async () => {
			const s = await setup();
			s.bus.emit('magic:changed', ferrymans(1));
			s.kingdom.reset();
			s.enter('pot-corridor');
			s.position.set(2, 0, 1);
			s.ctx.run.pouch = 40;
			s.bus.emit('player:died', { position: { x: 2, y: 0.85, z: 1 }, roomId: 'pot-corridor', sourceId: 'e' });
			s.kingdom.update((k) => (k.generation = 2));
			s.bus.emit('room:exited', { roomId: 'pot-corridor' });
			s.position.set(-3, 0, 0);
			s.enter('pot-corridor');
			s.position.set(2, 0, 1);
			s.step(2);
			s.step(150);
			expect(s.ctx.run.pouch).toBe(40);
		});
	});
});

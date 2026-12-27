import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type Damageable, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore, lyingRelics } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { describe, expect, it } from 'vitest';
import { createEnemiesSystem } from '../src/systems/enemies';
import { createGenerationSystem, HANDOFF_DELAY_S } from '../src/systems/generation';
import { HOME_COINS } from '../src/systems/generation/gift';
import { FIRE_S, HOME_ID } from '../src/systems/generation/home';
import { shortNote, SHORT_NOTE_WORDS } from '../src/systems/generation/notes-short';
import { roomName } from '../src/systems/generation/notes';
import { createLootSystem } from '../src/systems/loot';
import { ROOMS } from '../src/systems/world/rooms';

/**
 * The enemy that fells an heir keeps what it took (#638), through the three systems that share it, in the order the
 * game runs them. `boot` again on the same storage is a reload.
 */
const DT = 1 / 60;
const DEN = Object.values(ROOMS).find((r) => r.area === 'forest' && !r.gentle && r.states.base.spawns.filter((s) => s.kind === 'rusher').length > 1)!;
const RUSHERS = DEN.states.base.spawns.filter((s) => s.kind === 'rusher').map((s) => s.id);
const HERE = `${DEN.id}:${RUSHERS[0]}`;

async function boot(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'grudge', 5);
	const entities = new Entities();
	const position = new Vector3(0, 0, 0);
	entities.player = { position, facing: new Vector3(0, 0, 1), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	const debug = new Debug();
	const run = newRunState();
	const lingered: number[] = [];
	const time = { elapsed: 0, linger: (seconds: number) => lingered.push(seconds) };
	const scene = new Scene();
	const ctx = { scene, camera: new PerspectiveCamera(), physics: await createPhysics(), bus, kingdom, run, entities, time, rng: new Rng(1), debug, overlay: null, input: { pressed: () => false }, options: {}, settings: { get: () => ({}) } } as unknown as GameContext;
	bus.on('run:started', ({ runId }) => Object.assign(run, newRunState(run.runsThisSession + 1), { runId }));
	const beaten: GameEvents['grudge:beaten'][] = [];
	bus.on('grudge:beaten', (e) => beaten.push(e));
	const generation = createGenerationSystem();
	const systems = [generation, createEnemiesSystem(), createLootSystem()];
	for (const s of systems) s.init(ctx);
	bus.emit('game:ready', { seed: 5 });

	const enter = (roomId: string) => {
		if (entities.currentRoomId) bus.emit('room:exited', { roomId: entities.currentRoomId } as GameEvents['room:exited']);
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId: kingdom.room(roomId).stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		kingdom.save();
	};
	/** The heir falls with `coins`, and the next sets out. */
	const fall = (sourceId: string, coins: number) => {
		run.pouch = coins;
		bus.emit('player:died', { position: { x: 1, y: 0, z: 1 }, roomId: entities.currentRoomId!, sourceId });
		for (let t = 0; t < HANDOFF_DELAY_S + 0.2; t += DT) {
			time.elapsed += DT;
			generation.update!(DT);
		}
		bus.emit('run:continue', { generation: kingdom.get().generation });
	};
	/** The heir banks enough to stay, grows old by the fire, and the next sets out. */
	const page: { __game?: { do(action: string, ...args: unknown[]): unknown } } = {};
	debug.install(page, {});
	const comeHome = () => {
		enter('village');
		run.pouch += HOME_COINS;
		bus.emit('bank:request', {});
		entities.interactables.get(HOME_ID)!.interact();
		page.__game!.do('homeAnswer', true);
		for (let t = 0; t < FIRE_S + 0.5; t += DT) {
			time.elapsed += DT;
			generation.update!(DT);
		}
		bus.emit('run:continue', { generation: kingdom.get().generation });
	};
	const enemies = () => debug.snapshot().enemies as { id: string; kind: string; thief?: boolean }[];
	const thief = () => enemies().filter((e) => e.thief).map((e) => e.id);
	const beat = (id: string, attackerId = 'player') => {
		const d = entities.damageables.get(id) as Damageable;
		d.health = 0;
		d.onDeath!({ attackerId, amount: 9, direction: { x: 1, y: 0, z: 0 }, knockback: 1, position: d.position() });
	};
	const hurt = (id: string) => {
		const d = entities.damageables.get(id) as Damageable;
		d.onHit!({ attackerId: 'player', amount: 0.5, direction: { x: 1, y: 0, z: 0 }, knockback: 1, position: d.position() });
	};
	/** Struck down, and the next heir not yet chosen: a spell of theirs may still be in the air. */
	const strikeDown = (sourceId: string, coins: number) => {
		run.pouch = coins;
		(entities.player as unknown as { controllable: boolean }).controllable = false;
		entities.damageables.add({ id: 'player', kind: 'player', team: 'player', roomId: null, radius: 0.45, maxHealth: 3, health: 0, position: () => position } as unknown as Damageable);
		bus.emit('player:died', { position: { x: 1, y: 0, z: 1 }, roomId: entities.currentRoomId!, sourceId });
	};
	/** ...and then the next one sets out. */
	const handOver = () => {
		for (let t = 0; t < HANDOFF_DELAY_S + 0.2; t += DT) {
			time.elapsed += DT;
			generation.update!(DT);
		}
		entities.damageables.remove('player');
		(entities.player as unknown as { controllable: boolean }).controllable = true;
		bus.emit('run:continue', { generation: kingdom.get().generation });
	};
	const piles = () => (debug.snapshot().loot as { relics: string[] }).relics;
	const loose = () => (debug.snapshot().loot as { looseValue: number }).looseValue;
	const capes = () => scene.children.filter((o) => o.name === 'enemy:loose-cape').length;
	const said: string[] = [];
	bus.on('bark:show', ({ id, text }) => id === 'grudge.home' && said.push(text));
	return { lingered, capes, said, bus, kingdom, storage, run, enter, fall, comeHome, strikeDown, handOver, enemies, thief, beat, hurt, beaten, piles, loose, grudge: () => kingdom.get().grudge };
}

/** Every coin the family has out in the world, on the ground or on an enemy. */
const owed = (g: Awaited<ReturnType<typeof boot>>) => g.kingdom.get().relics.reduce((n, r) => n + r.coins, 0);

describe('an enemy that felled an heir (#638)', () => {
	it('has the cape and the coins when the next heir comes, and no pile lies there', async () => {
		const g = await boot();
		g.enter(DEN.id);
		expect(g.thief()).toEqual([]);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		expect(g.thief()).toEqual([HERE]);
		expect(g.piles()).toEqual([]);
		expect(owed(g)).toBe(30);
	});

	it('gives both back when it is beaten, and the family remembers who did it', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		const { name } = g.grudge()!;
		g.beat(HERE);
		expect(g.beaten).toMatchObject([{ name, heirName: 'Aldric', fromGeneration: 1 }]);
		expect(g.grudge()).toBeUndefined();
		// It comes off the body, time slows, and a line says whose it was. An ordinary one has none of that.
		expect([g.capes(), g.lingered.length]).toEqual([1, 1]);
		expect(g.said).toEqual(["Aldric's cape comes home."]);
		g.beat(`${DEN.id}:${RUSHERS[1]}`);
		expect([g.capes(), g.lingered.length]).toEqual([1, 1]);
		expect(owed(g)).toBe(0);
		expect(g.loose()).toBe(30);
		const first = g.kingdom.get().history[0]!;
		expect(first.cape).toEqual({ by: g.kingdom.get().heir.name, from: name });
		expect(first.recovered).toEqual([{ coins: 30, by: g.kingdom.get().heir.name }]);
	});

	it.each(['ember-bolt', 'deflect:shot-1'])('keeps the coins on it when %s, still in the air when the heir fell to something else, beats it', async (late) => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		g.strikeDown('nobody', 12);
		g.beat(HERE, late);
		expect(g.beaten).toEqual([]);
		expect([g.capes(), g.lingered.length]).toEqual([0, 0]);
		g.handOver();
		g.enter(DEN.id);
		expect(g.thief()).toEqual([HERE]);
		expect(owed(g)).toBe(42);
		g.beat(HERE);
		expect(g.loose()).toBe(30);
		expect(g.kingdom.get().history[0]!.cape?.by).toBe(g.kingdom.get().heir.name);
	});

	it.each(['ember-bolt', 'deflect:shot-1'])("leaves a new one's cape and coins alone when %s beats the old one", async (late) => {
		const g = await boot();
		const other = `${DEN.id}:${RUSHERS[1]}`;
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		g.strikeDown(other, 12);
		const { name } = g.grudge()!;
		g.beat(HERE, late);
		expect(g.beaten).toEqual([]);
		expect(g.grudge()?.name).toBe(name);
		g.handOver();
		g.enter(DEN.id);
		// The letter names the one who has something, and it does.
		expect(g.kingdom.get().inheritedChest.note!.short).toContain(`${name} got me`);
		expect(g.thief()).toEqual([other]);
		expect(g.piles()).toHaveLength(1);
		expect(owed(g)).toBe(42);
	});

	it('does not slow a fight that is still on: with another one up the cape only comes loose', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		g.hurt(`${DEN.id}:${RUSHERS[1]}`);
		g.beat(HERE);
		expect([g.capes(), g.lingered.length]).toEqual([1, 0]);
	});

	it('has one of the room\'s own stand in for an ambusher (#614), which is gone by the next visit', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.bus.emit('enemy:reinforce', { roomId: DEN.id, spawns: [{ id: 'danger-wave-1-1', kind: 'rusher', x: 3, z: 3 }] });
		g.fall(`${DEN.id}:danger-wave-1-1`, 30);
		expect(g.grudge()).toBeTruthy();
		g.enter(DEN.id);
		expect(RUSHERS.map((id) => `${DEN.id}:${id}`)).toContain(g.thief()[0]);
		g.beat(g.thief()[0]!);
		expect(g.loose()).toBe(30);
	});

	it('is the same after a reload', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		const again = await boot(g.storage);
		again.enter(DEN.id);
		expect(again.thief()).toEqual([HERE]);
		expect(again.piles()).toEqual([]);
		again.beat(HERE);
		expect(again.loose()).toBe(30);
		const after = await boot(again.storage);
		after.enter(DEN.id);
		expect(after.thief()).toEqual([]);
		expect(after.kingdom.get().history[0]!.cape).toBeTruthy();
	});

	it('keeps the cape of an heir who had no coins', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 0);
		g.enter(DEN.id);
		expect(g.thief()).toEqual([HERE]);
		g.beat(HERE);
		expect(g.beaten).toHaveLength(1);
		expect(g.loose()).toBe(0);
	});

	it('drops both piles and is nobody again when it fells a second heir', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		g.fall(HERE, 12);
		const again = await boot(g.storage);
		again.enter(DEN.id);
		expect(again.thief()).toEqual([]);
		expect(again.piles()).toHaveLength(2);
		expect(owed(again)).toBe(42);
	});

	it('hands over to a new killer, and the old coins are a pile', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		const other = `${DEN.id}:${RUSHERS[1]}`;
		g.fall(other, 12);
		g.enter(DEN.id);
		expect(g.thief()).toEqual([other]);
		expect(g.piles()).toEqual(['relic-1']);
		expect(owed(g)).toBe(42);
	});

	it('stands after a fall, a swarm and a blow from one already gone, and its coins outlast the limit on piles', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		for (const source of ['fall', `${DEN.id}:no-such`, 'debug', 'fall']) {
			g.enter(DEN.id);
			g.fall(source, 5);
		}
		g.enter(DEN.id);
		expect(g.thief()).toEqual([HERE]);
		expect(g.kingdom.get().relics.some((r) => r.coins === 30)).toBe(true);
	});

	describe('when its spawn is gone', () => {
		const later = async (change: (g: Awaited<ReturnType<typeof boot>>) => void, reload: boolean) => {
			const g = await boot();
			g.enter(DEN.id);
			g.fall(HERE, 30);
			change(g);
			g.kingdom.save();
			const next = reload ? await boot(g.storage) : g;
			next.enter(DEN.id);
			return next;
		};

		it.each([false, true])('another of its kind has the cape, and still does later (reload: %s)', async (reload) => {
			// As after a death to an ambush, or to an extra enemy the danger level has since moved.
			const g = await later((x) => x.kingdom.update((s) => (s.grudge!.spawnId = 'danger-9')), reload);
			expect(g.thief()).toHaveLength(1);
			expect(g.grudge()!.spawnId).not.toBe('danger-9');
			const [who] = g.thief();
			const again = await boot(g.storage);
			again.enter(DEN.id);
			expect(again.thief()).toEqual([who]);
			again.beat(who!);
			expect(again.loose()).toBe(30);
		});

		it.each([false, true])('the coins are a pile where none of its kind is left (reload: %s)', async (reload) => {
			const quiet = Object.values(ROOMS).find((r) => r.area !== 'village' && !r.states.base.spawns.length)!;
			const g = await later((x) =>
				x.kingdom.update((s) => {
					s.grudge!.roomId = quiet.id;
					s.relics[0]!.roomId = quiet.id;
				}), reload);
			g.enter(quiet.id);
			expect(g.grudge()).toBeUndefined();
			expect(g.piles()).toEqual(['relic-1']);
			const again = await boot(g.storage);
			again.enter(quiet.id);
			expect(again.piles()).toEqual(['relic-1']);
			expect(owed(again)).toBe(30);
		});
	});

	it('passes to the next heir when one comes home without having beaten it', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		g.enter(DEN.id);
		g.comeHome();
		expect(g.kingdom.get().history.at(-1)!.cause).toBe('banked');
		const again = await boot(g.storage);
		again.enter(DEN.id);
		expect(again.thief()).toEqual([HERE]);
		expect(again.piles()).toEqual([]);
		again.beat(HERE);
		expect(again.loose()).toBe(30);
		expect(again.kingdom.get().history[0]!.cape).toBeTruthy();
	});

	it('is nobody in the village', async () => {
		const g = await boot();
		const home = Object.values(ROOMS).find((r) => r.area === 'village' && r.states.base.spawns.some((s) => s.kind === 'rusher'))!;
		g.enter(home.id);
		g.fall(`${home.id}:${home.states.base.spawns.find((s) => s.kind === 'rusher')!.id}`, 9);
		expect(g.grudge()).toBeUndefined();
		expect(lyingRelics(g.kingdom.get())).toHaveLength(1);
	});

	it('is named in both letters', async () => {
		const g = await boot();
		g.enter(DEN.id);
		g.fall(HERE, 30);
		const { note } = g.kingdom.get().inheritedChest;
		// Its room may have changed so that nobody is left to hold it; not in this kingdom.
		const { name } = g.grudge()!;
		expect(note!.text).toContain(name);
		expect(note!.short).toContain(name);
	});

	it('leaves the short letter within its length, whatever changed and wherever they fell', () => {
		const long: string[] = [];
		const placeless: string[] = [];
		for (const den of Object.values(ROOMS))
			for (const room of Object.values(ROOMS))
				for (const stateId of Object.keys(room.states)) {
					if (stateId === 'base') continue;
					const text = shortNote(ROOMS, { fellIn: den.id, thief: 'Bramblejaw', changes: [{ roomId: room.id, stateId, reason: 'visited' } as never] });
					if (text.split(/\s+/).length > SHORT_NOTE_WORDS) long.push(text);
					// A line about the room they fell in doesn't name it, so the opening must.
					if (room === den && !text.toLowerCase().includes(roomName(ROOMS, den.id))) placeless.push(text);
					expect(text).toContain('Bramblejaw got me');
				}
		expect(long).toEqual([]);
		expect(placeless).toEqual([]);
	});
});

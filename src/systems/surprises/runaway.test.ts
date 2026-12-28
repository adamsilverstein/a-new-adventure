import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents, SurpriseKind } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { ROOMS, cutOff } from '../world/rooms';
import { createSurprisesSystem } from '.';
import { SURPRISE, pickSurprise, type SurprisesSlice } from './rules';
import { RUNAWAY } from './runaway';

const ROOM = 'mushroom-ring';

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', 1);
	const player = { position: new Vector3(3, 0, 2), velocity: new Vector3(), controllable: true };
	entities.player = player as unknown as PlayerHandle;
	const heir = { id: 'player', team: 'player' as const, kind: 'player' as const, subkind: 'heir', roomId: '', radius: 0.45, maxHealth: 3, health: 3, position: () => player.position };
	entities.damageables.add(heir);
	const system = createSurprisesSystem();
	const debug = new Debug();
	system.init({ bus, entities, kingdom, time: { speed: 1 }, debug } as unknown as GameContext);
	const log: string[] = [];
	for (const type of ['enemy:reinforce', 'enemy:attack', 'enemy:telegraph', 'enemy:spawned', 'doors:shut', 'surprise:warned', 'pouch:spend'] as const) bus.on(type, () => log.push(type));
	bus.on('surprise:started', ({ event }) => log.push(`started ${event}`));
	bus.on('surprise:ended', ({ won }) => log.push(won ? 'caught' : 'got away'));
	bus.on('loot:give', ({ value }) => log.push(`coins ${value}`));
	const slice = () => kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null }));
	return {
		log,
		bus,
		entities,
		heir,
		player,
		kingdom,
		slice,
		enter(roomId = ROOM) {
			bus.emit('room:exited', { roomId: '' });
			entities.currentRoomId = roomId;
			bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		},
		run(seconds: number) {
			for (let t = 0; t < seconds; t += 1 / 60) system.update!(1 / 60);
		},
		foe: (what: object) => entities.damageables.add({ ...heir, id: `${ROOM}:foe`, team: 'enemy', kind: 'enemy', roomId: ROOM, ...what } as never),
		/** Walk in with this next in line, on the first life it falls to. */
		due(kind = 'runaway', last: SurpriseKind | null = null, armed = true) {
			// None of them overdue, so it is up to chance.
			const met = () => ({ ambush: kingdom.get().generation - 1, traveller: kingdom.get().generation - 1, runaway: kingdom.get().generation - 1 });
			kingdom.update((s) => void (s.generation = Math.max(2, s.generation)));
			for (let i = 0; i < 100 && pickSurprise(1, kingdom.get().generation, last, met()) !== kind; i++) kingdom.update((s) => void s.generation++);
			Object.assign(slice(), { generation: kingdom.get().generation, rooms: 99, done: false, last: last && { event: last, roomId: 'weir' }, recent: undefined, met: met() });
			this.enter();
			if (armed) expect(debug.snapshot().surprise).toMatchObject({ armed: ROOM, kind });
		},
		dry: (fn: (x: number, z: number) => boolean) => void (entities.dry = fn),
		glint: () => (debug.snapshot().surprise as { runaway: { hoard: { x: number; z: number } | null } }).runaway.hoard,
		beast: () => entities.damageables.all().find((d) => d.subkind === 'runaway'),
		blow() {
			const b = this.beast()!;
			b.health = 0;
			b.onDeath!({ attackerId: 'player', amount: 1, direction: { x: 0, y: 0, z: 1 }, knockback: 0, position: b.position() });
		},
		next() {
			kingdom.update((s) => void s.generation++);
			this.slice().done = true;
		},
	};
}

describe('a runaway', () => {
	it('crosses the room and is gone, and nothing about it is an attack', () => {
		const g = setup();
		g.due();
		g.run(0.8);
		expect(g.log).toEqual(['started runaway']);
		const beast = g.beast()!;
		expect([beast.team, beast.kind]).toEqual(['neutral', 'breakable']);
		const before = beast.position();
		g.run(1);
		expect(Math.hypot(beast.position().x - before.x, beast.position().z - before.z)).toBeGreaterThan(2);
		g.run(8);
		expect(g.log).toEqual(['started runaway', 'got away']);
		expect(g.beast()).toBeUndefined();
		expect(g.heir.health).toBe(3);
	});

	it('drops the chest at one blow, pays once, and leaves nothing behind', () => {
		const g = setup();
		g.due();
		g.run(1);
		g.blow();
		expect(g.log).toEqual(['started runaway', `coins ${RUNAWAY.coins}`, 'caught']);
		expect(g.beast()).toBeUndefined();
		g.run(8);
		expect(g.log).toHaveLength(3);
		g.next();
		g.enter();
		expect(g.slice().hoards).toEqual([]);
	});

	it('leaves half for the next heir where it went, once, and through a reload', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		g.due();
		g.run(9);
		const { x, z, coins } = g.slice().hoards![0]!;
		expect(coins).toBe(RUNAWAY.coins / 2);
		// Not for the one it got away from.
		g.enter();
		g.player.position.set(x, 0, z);
		g.run(0.2);
		expect(g.log).toEqual(['started runaway', 'got away']);

		const later = setup(storage);
		later.next();
		later.enter();
		later.run(0.2);
		expect(later.log).toEqual([]);
		later.player.position.set(x, 0, z);
		later.run(0.2);
		expect(later.log).toEqual([`coins ${coins}`]);
		later.enter();
		later.run(0.2);
		expect(later.log).toHaveLength(1);
	});

	it('counts as got away when the heir reloads, leaves or falls in the middle of it', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		g.due();
		g.run(1);
		expect(setup(storage).slice()).toMatchObject({ done: true, last: { event: 'runaway' }, hoards: [{ coins: RUNAWAY.left }] });
		g.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: ROOM, sourceId: '' });
		expect(g.log).toEqual(['started runaway', 'got away']);
		expect(g.beast()).toBeUndefined();
	});

	it('waits for a cutscene to end, and stands still through one that starts', () => {
		const g = setup();
		g.due();
		g.bus.emit('cinematic:started', { id: 'a' } as never);
		g.run(1);
		expect(g.log).toEqual([]);
		g.bus.emit('cinematic:ended', { id: 'a' } as never);
		g.run(0.9);
		const at = g.beast()!.position();
		g.bus.emit('cinematic:started', { id: 'b' } as never);
		g.run(1);
		expect(g.beast()!.position()).toEqual(at);
	});

	it('comes to an heir on one heart too: it can do them no harm', () => {
		const g = setup();
		g.heir.health = 1;
		g.due();
		g.run(0.8);
		expect(g.log).toEqual(['started runaway']);
	});

	it('keeps every chest that got away, however many', () => {
		const g = setup();
		g.due();
		g.run(9);
		g.next();
		g.due();
		g.run(9);
		expect(g.slice().hoards).toHaveLength(2);
		g.log.length = 0;
		g.next();
		g.enter();
		// Two that lie in the same place are picked up together.
		for (let at = g.glint(); at; at = g.glint()) {
			const { x, z } = at;
			g.player.position.set(x, 0, z);
			g.run(0.2);
		}
		expect(g.log).toEqual([`coins ${RUNAWAY.left}`, `coins ${RUNAWAY.left}`]);
		expect(g.slice().hoards).toEqual([]);
	});

	it('saves only once loot/ has the coins, so a crash as they are handed over loses none', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		g.due();
		g.run(1);
		g.blow();
		expect(setup(storage).slice().hoards).toHaveLength(1);
		g.run(0.1);
		expect(setup(storage).slice().hoards).toEqual([]);
	});

	it('never drops a chest in water, nor leaves it there when the room floods', () => {
		const g = setup();
		// All but the west half is under water.
		g.dry((x) => x < 0);
		g.due();
		g.run(3);
		expect(g.log).toEqual([]);
		g.dry(() => true);
		g.run(10);
		const { x } = g.slice().hoards![0]!;
		const side = Math.sign(x) || 1;
		g.dry((at) => at * side < 0);
		g.next();
		g.enter();
		expect(g.glint()!.x * side).toBeLessThan(0);
	});

	it('comes in an ambush’s stead for an heir too hurt to fight, in the same room', () => {
		const g = setup();
		g.due('ambush');
		g.heir.health = 1.5;
		g.run(2);
		expect(g.log).toEqual(['started runaway']);
		// Not when the family met one last: then the ambush waits for them to heal.
		const h = setup();
		h.due('ambush', 'runaway');
		h.heir.health = 1.5;
		h.run(3);
		expect(h.log).toEqual([]);
		h.heir.health = 3;
		h.run(3);
		expect(h.log.slice(0, 2)).toEqual(['surprise:warned', 'doors:shut']);
	});

	it('leaves somebody by the way instead, where neither would do as a hurt heir walks in', () => {
		const g = setup();
		g.heir.health = 1.5;
		g.due('ambush', 'runaway', false);
		g.run(3);
		expect(g.log).toEqual(['started traveller']);
	});

	it('lets an heir run out of the door, and breaks out once they stop or turn back', () => {
		const g = setup();
		g.due();
		g.player.velocity.set(0, 0, 7);
		g.run(3);
		expect(g.log).toEqual([]);
		g.player.velocity.set(0, 0, 0);
		g.run(0.8);
		expect(g.log).toEqual(['started runaway']);
	});

	it('comes to a hurt heir due an ambush where a traveller has nothing to lean on', () => {
		for (const [last, comes] of [['traveller', true], [null, true], ['runaway', false]] as const) {
			const g = setup();
			g.heir.health = 1;
			g.due('ambush', last, false);
			// `due` walks into a room with a seat, so begin again in one without.
			Object.assign(g.slice(), { rooms: 99, done: false, last: last && { event: last, roomId: 'mushroom-ring' }, traveller: null });
			g.log.length = 0;
			g.player.position.set(0, 0, 1);
			g.enter('bridge-foot');
			g.run(4);
			expect(g.log.filter((l) => l.startsWith('started')), `${last}`).toEqual(comes ? ['started runaway'] : []);
		}
	});

	it('comes out among enemies who haven’t noticed the heir, well clear of them, and never past anyone who shoots', () => {
		for (const [subkind, awake, comes] of [['rusher', false, true], ['rusher', true, false], ['caster', false, false]] as const) {
			const g = setup();
			g.due();
			const at = { x: -6, y: 0, z: -3 };
			g.foe({ subkind, awake: () => awake, position: () => at });
			g.run(SURPRISE.among - 0.2);
			expect(g.log).toEqual([]);
			g.run(3);
			expect(g.log.includes('started runaway'), `${subkind} ${awake}`).toBe(comes);
			if (!comes) continue;
			const { x, z } = g.slice().hoards![0]!;
			expect(Math.hypot(x - at.x, z - at.z)).toBeGreaterThanOrEqual(SURPRISE.clear);
		}
	});

	it('comes past an enemy across the water, but not while a caster there is up and can shoot the heir', () => {
		const roomId = 'reed-shallows';
		const [near, far] = [{ x: -6, z: 4 }, { x: -7, z: 6 }];
		for (const [subkind, awake, from, comes] of [['rusher', true, near, true], ['caster', false, near, true], ['caster', true, near, false], ['caster', true, far, true]] as const) {
			const g = setup();
			g.due();
			g.enter(roomId);
			g.player.position.set(from.x, 0, from.z);
			const at = { x: -4.5, y: 0, z: -7.5 };
			expect(cutOff(ROOMS[roomId]!, 'base', g.player.position, [at])).toBe(true);
			expect(Math.hypot(at.x - from.x, at.z - from.z) <= SURPRISE.shot).toBe(from === near);
			g.entities.foesAwake = awake;
			g.foe({ roomId, subkind, awake: () => awake, position: () => at });
			g.run(4);
			expect(g.log.includes('started runaway'), `${subkind} ${awake} from ${from.x},${from.z}`).toBe(comes);
		}
	});
});

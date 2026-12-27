import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { createSurprisesSystem } from '.';
import type { SurprisesSlice } from './rules';
import { RUNAWAY } from './runaway';

const ROOM = 'mushroom-ring';

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', 1);
	const player = { position: new Vector3(3, 0, 2), controllable: true };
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
		/** Next in line for a runaway: the family's last two were the others. */
		due() {
			kingdom.update((s) => void (s.generation = 2));
			while (true) {
				Object.assign(slice(), { generation: kingdom.get().generation, rooms: 99, done: false, last: null });
				bus.emit('room:exited', { roomId: '' });
				this.enter();
				if ((debug.snapshot().surprise as { kind: string; armed: string | null }).kind === 'runaway' && (debug.snapshot().surprise as { armed: string | null }).armed) return;
				kingdom.update((s) => void s.generation++);
			}
		},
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
		const at = g.slice().hoard;
		expect(at).toBeNull();
	});

	it('leaves half for the next heir where it went, once, and through a reload', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		g.due();
		g.run(9);
		const { x, z, coins } = g.slice().hoard!;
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
		expect(setup(storage).slice()).toMatchObject({ done: true, last: { event: 'runaway' }, hoard: { coins: RUNAWAY.left } });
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
});

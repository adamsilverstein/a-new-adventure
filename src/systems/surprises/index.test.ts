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
import { SURPRISE, roomsBefore } from './rules';


function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', 1);
	entities.player = { position: new Vector3(), controllable: true } as unknown as PlayerHandle;
	const heir = { id: 'player', team: 'player' as const, kind: 'player' as const, subkind: 'heir', roomId: '', radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x: 0, y: 0, z: 0 }) };
	entities.damageables.add(heir);
	const system = createSurprisesSystem();
	system.init({ bus, entities, kingdom, debug: new Debug() } as unknown as GameContext);
	const log: string[] = [];
	bus.on('doors:shut', ({ shut }) => log.push(shut ? 'shut' : 'open'));
	bus.on('surprise:ended', ({ won }) => log.push(won ? 'won' : 'over'));
	bus.on('heal:request', () => log.push('heal'));
	const foes: (() => void)[] = [];
	bus.on('enemy:reinforce', ({ roomId, spawns }) => {
		log.push(`wave ${spawns.length}`);
		for (const s of spawns) foes.push(entities.damageables.add({ ...heir, id: `${roomId}:${s.id}`, team: 'enemy', kind: 'enemy', subkind: s.kind, roomId, health: 1 }));
	});
	return {
		log,
		heir,
		kingdom,
		entities,
		enter(roomId: string) {
			bus.emit('room:exited', { roomId: '' });
			entities.currentRoomId = roomId;
			bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		},
		run(seconds: number) {
			for (let t = 0; t < seconds; t += 1 / 60) system.update!(1 / 60);
		},
		clear: () => foes.splice(0).forEach((off) => off()),
	};
}

/** Walk far enough that the next room may hold it, then into that room. */
function walkTo(g: ReturnType<typeof setup>, last = 'mushroom-ring') {
	const { seed, generation } = g.kingdom.get();
	for (let i = 0; i < roomsBefore(seed, generation); i++) g.enter(i % 2 ? 'fallen-oak' : 'thorn-maze');
	expect(g.log).toEqual([]);
	g.enter(last);
}

describe('an ambush', () => {
	it('shuts the doors, sends two waves, then opens them and gives a heart back', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.quiet + 0.1);
		expect(g.log).toEqual(['shut']);
		g.run(SURPRISE.warning);
		expect(g.log).toEqual(['shut', 'wave 2']);
		g.run(3);
		g.clear();
		g.run(SURPRISE.between + 0.1);
		expect(g.log).toEqual(['shut', 'wave 2', 'wave 1']);
		g.clear();
		g.run(0.1);
		expect(g.log.slice(3)).toEqual(['open', 'heal', 'won']);
	});

	it('comes once in a life, not again after a reload, and not twice running in one room', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		walkTo(g);
		g.run(2);
		const again = setup(storage);
		for (let i = 0; i < 12; i++) {
			again.enter(i % 2 ? 'fallen-oak' : 'mushroom-ring');
			again.run(2);
		}
		expect(again.log).toEqual([]);

		again.kingdom.update((s) => void s.generation++);
		const { seed, generation } = again.kingdom.get();
		for (let i = 0; i < roomsBefore(seed, generation) + 3; i++) {
			again.enter('mushroom-ring');
			again.run(2);
		}
		expect(again.log).toEqual([]);
		again.enter('fallen-oak');
		again.run(1);
		expect(again.log).toEqual(['shut']);
	});

	it('waits for the room to be clear, the heir to be away from the doors, and two hearts', () => {
		const g = setup();
		walkTo(g);
		const off = g.entities.damageables.add({ ...g.heir, id: 'mushroom-ring:a', team: 'enemy', kind: 'enemy', roomId: 'mushroom-ring' });
		g.run(2);
		expect(g.log).toEqual([]);
		off();
		g.heir.health = 1;
		g.run(2);
		expect(g.log).toEqual([]);
		g.heir.health = 3;
		g.run(1);
		expect(g.log).toEqual(['shut']);
	});

	it('never locks an heir in: the doors open when time is up, or when they leave', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.limit + 2);
		expect(g.log.slice(-2)).toEqual(['open', 'over']);
		const h = setup();
		walkTo(h);
		h.run(1);
		h.enter('fallen-oak');
		expect(h.log).toEqual(['shut', 'open', 'over']);
	});
});

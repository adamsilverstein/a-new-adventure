import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { DANGER, dangerLevel } from '@core/danger';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { vec3 } from '@core/types';
import { createEnemiesSystem } from '../src/systems/enemies';
import { itemDef } from '../src/systems/magic/rules';
import { ROOMS, dangerSpawns } from '../src/systems/world/rooms';

/** enemies/ alone on a kingdom, walking from room to room. */
function setup(seed = 7) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', seed);
	const run = { ...newRunState(), runId: 'r1' };
	const debug = new Debug();
	const enemies = createEnemiesSystem();
	enemies.init({ bus, entities, kingdom, run, debug, scene: new Scene(), rng: new Rng(seed) } as unknown as GameContext);
	const foes = () => entities.damageables.all().filter((d) => d.team === 'enemy');
	const enter = (roomId: string, stateId = 'base') => {
		bus.emit('room:exited', { roomId: entities.currentRoomId ?? 'village' } as never);
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: vec3() });
		return foes().map((f) => f.id);
	};
	const breakSeal = (id: string) => kingdom.update((s) => void (s.seals[id] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
	const find = (...items: string[]) => kingdom.update((s) => void s.items.push(...items));
	return { kingdom, run, enter, breakSeal, find, foes };
}

describe('rising danger (#569)', () => {
	it('counts only items the catalogue has', () => {
		for (const id of DANGER.majorItems) expect(itemDef(id), id).toBeDefined();
	});

	it('leaves every room of a fresh kingdom as authored', () => {
		const s = setup();
		for (const room of Object.values(ROOMS)) {
			const authored = room.states.base.spawns.filter((x) => x.kind !== 'guardian' && x.kind !== 'swarm').map((x) => `${room.id}:${x.id}`);
			expect(s.enter(room.id).filter((id) => !/\.\d+$/.test(id)).sort(), room.id).toEqual(authored.sort());
		}
	});

	it('adds its enemies once a seal breaks, where danger.ts puts them for the seed', () => {
		const s = setup(42);
		expect(s.enter('toll-house')).toHaveLength(2);
		s.run.runId = 'r2';
		s.breakSeal('seal-stone');
		expect(dangerLevel(s.kingdom.get())).toBe(1);
		const [extra] = dangerSpawns(ROOMS['toll-house']!, 'base', 1, 42);
		s.enter('toll-house');
		const foe = s.foes().find((f) => f.id === `toll-house:${extra!.id}`)!;
		expect(foe.subkind).toBe(extra!.kind);
		expect(foe.position()).toMatchObject({ x: extra!.x, z: extra!.z });
	});

	it('does not refill a room the heir already fought through when the danger rises mid-run', () => {
		const s = setup();
		s.enter('toll-house');
		for (const f of s.foes()) f.onDeath?.({} as never);
		s.breakSeal('seal-stone');
		s.find(...DANGER.majorItems);
		expect(s.enter('mill-race').length).toBeGreaterThan(2);
		expect(s.enter('toll-house')).toEqual([]);
		// The next heir meets it grown.
		s.run.runId = 'r2';
		expect(s.enter('toll-house').length).toBeGreaterThan(2);
	});

	it('keeps an extra enemy down for the rest of the run, like any other', () => {
		const s = setup();
		s.breakSeal('seal-stone');
		s.enter('toll-house');
		s.foes().find((f) => f.id === 'toll-house:danger-1')!.onDeath?.({} as never);
		expect(s.enter('toll-house')).toHaveLength(2);
	});
});

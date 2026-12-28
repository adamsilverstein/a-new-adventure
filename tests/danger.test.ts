import type { HitInfo } from '@core/entities';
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
import { ROOMS, dangerSpawns, onFirstLook, spawnsIn } from '../src/systems/world/rooms';

/** enemies/ alone on a kingdom, walking from room to room. */
function setup(seed = 7, storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', seed);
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
	const nextHeir = () => {
		kingdom.update((s) => void s.generation++);
		run.runId = `r${kingdom.get().generation}-next`;
	};
	return { nextHeir, kingdom, run, enter, breakSeal, find, foes };
}

const BLOW: HitInfo = { attackerId: 'player', amount: 9, direction: { x: 1, y: 0, z: 0 }, knockback: 4, position: { x: 0, y: 0, z: 0 } };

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
		expect(s.enter('mushroom-ring')).toHaveLength(2);
		s.nextHeir();
		s.breakSeal('seal-stone');
		expect(dangerLevel(s.kingdom.get())).toBe(1);
		const [extra] = dangerSpawns(ROOMS['mushroom-ring']!, 'base', 1, 42);
		s.enter('mushroom-ring');
		const foe = s.foes().find((f) => f.id === `mushroom-ring:${extra!.id}`)!;
		expect(foe.subkind).toBe(extra!.kind);
		expect(foe.position()).toMatchObject({ x: extra!.x, z: extra!.z });
	});

	it('does not refill a room the heir already fought through when the danger rises mid-run', () => {
		const s = setup();
		s.enter('mushroom-ring');
		for (const f of s.foes()) f.onDeath?.(BLOW);
		s.breakSeal('seal-stone');
		s.find(...DANGER.majorItems);
		expect(s.enter('woodcutter-camp').length).toBeGreaterThan(3);
		expect(s.enter('mushroom-ring')).toEqual([]);
		// The next heir meets it grown.
		s.nextHeir();
		expect(s.enter('mushroom-ring').length).toBeGreaterThan(2);
	});

	it('keeps a room at the level this heir met it at through a reload, until the next heir', () => {
		const storage = new MemoryStorage();
		const before = setup(7, storage);
		expect(before.enter('mushroom-ring')).toHaveLength(2);
		before.breakSeal('seal-stone');
		before.breakSeal('river-seal');
		before.find(...DANGER.majorItems);
		before.kingdom.save();

		const after = setup(7, storage);
		after.run.runId = 'r2';
		expect(dangerLevel(after.kingdom.get())).toBe(DANGER.max);
		expect(after.enter('mushroom-ring')).toHaveLength(2);
		expect(after.enter('woodcutter-camp').length).toBeGreaterThan(3);
		after.nextHeir();
		expect(after.enter('mushroom-ring').length).toBeGreaterThan(2);
	});

	it('loads a save from before the met levels were kept', () => {
		const storage = new MemoryStorage();
		const s = setup(7, storage);
		s.kingdom.update((k) => void delete k.systems.enemies);
		s.kingdom.save();
		expect(setup(7, storage).enter('mushroom-ring')).toHaveLength(2);
	});

	it('keeps an extra enemy down for the rest of the run, like any other', () => {
		const s = setup();
		s.breakSeal('seal-stone');
		s.enter('mushroom-ring');
		s.foes().find((f) => f.id === 'mushroom-ring:danger-1')!.onDeath?.(BLOW);
		expect(s.enter('mushroom-ring')).toHaveLength(2);
	});
});

describe('a first look at the river (#783)', () => {
	/** Everyone standing in a room at a danger level: id, kind and health. */
	const stand = (roomId: string, level: number) => {
		const s = setup(42);
		if (level > 0) s.breakSeal('seal-stone');
		if (level > 1) s.find('ember-charm', 'ancestor-blade');
		expect(dangerLevel(s.kingdom.get())).toBe(level);
		s.enter(roomId);
		return s.foes().filter((f) => f.subkind !== 'swarm').map((f) => ({ id: f.id.slice(roomId.length + 1), kind: f.subkind, health: f.health }));
	};
	const river = Object.values(ROOMS).filter((r) => r.area === 'river' && !r.gentle);

	it('has weak rushers only, but for the mill race\'s one, and nobody added shoots', () => {
		let weak = 0;
		for (const room of river) {
			const foes = stand(room.id, 1);
			expect(foes.filter((f) => f.kind === 'rusher').map((f) => f.id), room.id).toEqual(room.id === 'mill-race' ? ['race-rusher-1'] : []);
			expect(foes.filter((f) => f.id.startsWith('danger-') && f.kind !== 'weak-rusher'), room.id).toEqual([]);
			weak += foes.filter((f) => f.kind === 'weak-rusher').length;
		}
		expect(weak).toBeGreaterThan(6);
	});

	it('gives one that stands alone a second hit to take, and no other', () => {
		expect(stand('weir', 1)).toContainEqual({ id: 'danger-1', kind: 'weak-rusher', health: 2 });
		expect(stand('mill-race', 1).filter((f) => f.kind === 'weak-rusher').map((f) => f.health)).toEqual([1]);
	});

	it('leaves the old ford to the tank until the next danger level, and its caster only stays if it wears a cape', () => {
		expect(stand('old-ford', 1).map((f) => f.id)).not.toContain('caster-bank');
		expect(stand('old-ford', 1).map((f) => f.kind)).toContain('tank');
		expect(stand('old-ford', 2).map((f) => f.id)).toContain('caster-bank');
		const ford = ROOMS['old-ford']!;
		expect(onFirstLook(ford, ford.states.base.spawns, 'caster-bank').map((s) => s.id)).toContain('caster-bank');
	});

	it('still shows every heir a caster across the water on either way to the bridge', () => {
		for (const roomId of ['reed-shallows', 'stepping-stones']) expect(stand(roomId, 1).map((f) => f.kind), roomId).toContain('caster');
	});

	it('is over at the next danger level, and never was in the forest or in a gentle room', () => {
		for (const room of river) {
			const authored = spawnsIn(room, 'base', 2, 42).filter((s) => s.kind !== 'swarm' && s.kind !== 'guardian').map((s) => [s.id, s.kind]);
			expect(stand(room.id, 2).map((f) => [f.id, f.kind]).sort(), room.id).toEqual(authored.sort());
		}
		expect(stand('willow-gate', 1).map((f) => f.kind)).toEqual(['rusher']);
		expect(stand('mushroom-ring', 1).map((f) => f.kind)).toContain('rusher');
	});

	it('leaves the one with a fallen heir\'s cape full grown', () => {
		const s = setup(42);
		s.breakSeal('seal-stone');
		s.kingdom.update((k) => void (k.grudge = { name: 'Bramblejaw', kind: 'rusher', roomId: 'mill-race', spawnId: 'race-rusher-1', heirName: 'Osric', generation: 1, relicId: null }));
		s.nextHeir();
		s.enter('mill-race');
		expect(Object.fromEntries(s.foes().map((f) => [f.id, f.subkind]))).toEqual({ 'mill-race:race-rusher-1': 'rusher', 'mill-race:race-rusher-2': 'weak-rusher' });
	});
});

import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { STAYED_ID } from '@core/danger';
import { Debug } from '@core/debug';
import { Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import type { RoomStateId } from '@core/types';
import { VILLAGE_PROJECTS } from '@core/village';
import { createSurprisesSystem } from '.';
import { PATH_POSTS, ROOMS, START_ROOM, signSpot, stayedSpot } from '../world/rooms';
import { floorSpots } from '../world/rooms/danger';
import { SURPRISE, mayAmbush, type SurprisesSlice } from './rules';
import { seatFor } from './seat';
import { TRAVELLER } from './traveller';

const WALK = ['woodcutter-camp', 'mushroom-ring', 'thorn-maze', 'mill-race'];

function setup(storage = new MemoryStorage(), seed = 2) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', seed);
	entities.player = { position: new Vector3(), facing: new Vector3(0, 0, 1), velocity: new Vector3(), controllable: true } as unknown as PlayerHandle;
	const heir = { id: 'player', team: 'player' as const, kind: 'player' as const, subkind: 'heir', roomId: '', radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x: 0, y: 0, z: 0 }) };
	entities.damageables.add(heir);
	const held = new Set<string>();
	const debug = new Debug();
	const system = createSurprisesSystem();
	system.init({ bus, entities, kingdom, debug, time: { speed: 1 }, input: { held: (a: string) => held.has(a) } } as unknown as GameContext);
	const log: string[] = [];
	const hidden: string[] = [];
	// combat/'s part.
	bus.on('hearts:give', ({ hearts, to }) => {
		if (heir.health >= hearts + 1) bus.emit('hearts:given', { hearts: (heir.health -= hearts), maxHearts: 3, to });
	});
	bus.on('bark:show', ({ text, speaker }) => log.push(`${speaker ?? '-'}: ${text}`));
	bus.on('bark:hide', ({ id }) => hidden.push(id));
	bus.on('loot:give', ({ value }) => log.push(`coins ${value}`));
	bus.on('cinematic:request', ({ id }) => log.push(id));
	bus.on('surprise:warned', () => log.push('warned'));
	const slice = () => kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null }));
	const g = {
		log,
		hidden,
		bus,
		heir,
		held,
		kingdom,
		entities,
		slice,
		enter(roomId: string, stateId: RoomStateId = 'base') {
			bus.emit('room:exited', { roomId: entities.currentRoomId ?? '' });
			entities.currentRoomId = roomId;
			bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			// Their place is looked for a little in each step.
			for (let i = 0; i < 200; i++) system.update!(0);
		},
		stand(at: { x: number; z: number }) {
			entities.player!.position.set(at.x, 0, at.z + 1.2);
		},
		run(seconds: number) {
			for (let s = 0; s < seconds; s += 1 / 60) system.update!(1 / 60);
		},
		at: () => (debug.snapshot().surprise as { here: { at: { x: number; z: number } } | null }).here?.at ?? null,
		prompt: () => entities.interactables.all().find((i) => i.id.endsWith(':traveller')),
		next(name: string) {
			kingdom.update((s) => {
				s.generation++;
				s.heir.name = name;
			});
		},
		/** Walk on until somebody is sitting there. */
		find() {
			for (let i = 0; i < 12 && !g.prompt(); i++) g.enter(WALK[i % WALK.length]!);
			g.stand(slice().traveller!);
			return g.prompt()!;
		},
	};
	// The second heir of a family that has met an ambush.
	kingdom.update((s) => void (s.generation = 2));
	slice().last = { event: 'ambush', roomId: 'thorn-maze' };
	return g;
}

describe('the wounded traveller', () => {
	it('is this life’s one surprise, met within the same rooms as an ambush', () => {
		expect(WALK.every((r) => mayAmbush(r, 'base'))).toBe(true);
		const g = setup();
		g.find();
		expect(g.slice()).toMatchObject({ done: true, last: { event: 'traveller' } });
		expect(g.slice().rooms).toBeLessThanOrEqual(SURPRISE.rooms[1] + 3);
		g.run(1);
		for (const r of WALK) {
			g.enter(r);
			g.run(3);
		}
		expect(g.log).not.toContain('warned');
	});

	it('asks for nothing until the room is clear and the buttons have been let go of', () => {
		const g = setup();
		const prompt = g.find();
		const off = g.entities.damageables.add({ ...g.heir, id: 'foe', team: 'enemy', kind: 'enemy', roomId: g.entities.currentRoomId!, health: 1 });
		g.run(2);
		expect(prompt.enabled()).toBe(false);
		off();
		g.held.add('interact');
		g.run(2);
		expect(prompt.enabled()).toBe(false);
		g.held.clear();
		g.run(TRAVELLER.still / 2);
		expect(prompt.enabled()).toBe(false);
		g.run(TRAVELLER.still);
		expect(prompt.enabled()).toBe(true);
	});

	it('takes one heart, once, and gets up with a word of thanks', () => {
		const g = setup();
		const prompt = g.find();
		g.run(1);
		g.log.length = 0;
		prompt.interact();
		prompt.interact();
		expect(g.heir.health).toBe(2);
		expect(g.log).toEqual(['traveller:kneel']);
		g.run(TRAVELLER.rise + 0.1);
		expect(g.log[1]).toContain('A traveller: Bless you');
		expect(prompt.enabled()).toBe(false);
	});

	it('stops calling for help once the heir is on their knees', () => {
		const g = setup();
		const prompt = g.find();
		g.run(1);
		expect(g.log.at(-1)).toContain('Is somebody there?');
		prompt.interact();
		expect(g.hidden).toContain('traveller.call');
	});

	it('isn’t followed by another while they wait with the purse', () => {
		const g = setup();
		const prompt = g.find();
		g.run(1);
		prompt.interact();
		const first = { ...g.slice().traveller! };
		// Two heirs on, the one between having met an ambush and never having come by.
		g.next('Edda');
		g.next('Finn');
		g.slice().last = { event: 'ambush', roomId: 'mill-race' };
		for (let i = 0; i < 12; i++) g.enter(WALK[i % WALK.length]!);
		expect(g.prompt()).toBeUndefined();
		expect(g.slice().traveller).toEqual(first);
	});

	it('costs an heir on their last heart nothing, and leaves it open', () => {
		const g = setup();
		g.heir.health = 1;
		const prompt = g.find();
		g.run(1);
		prompt.interact();
		expect(g.heir.health).toBe(1);
		expect(g.slice().traveller!.helped).toBe(false);
		expect(g.log.at(-1)).toContain('worse hurt than I am');
		g.heir.health = 2;
		prompt.interact();
		expect(g.slice().traveller!.helped).toBe(true);
	});

	it('is still sitting there after a reload in the same life', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		g.find();
		const room = g.entities.currentRoomId!;
		g.kingdom.save();
		const again = setup(storage);
		again.enter(room);
		expect(again.prompt()).toBeDefined();
	});

	it('gives the next heir a purse, once, naming the one who stopped', () => {
		const g = setup();
		g.kingdom.update((s) => void (s.heir.name = 'Bram'));
		const prompt = g.find();
		g.run(1);
		prompt.interact();
		// The heir falls before the traveller is even on their feet.
		g.next('Edda');
		g.log.length = 0;
		g.enter(START_ROOM);
		g.stand(TRAVELLER.home);
		g.run(2);
		expect(g.log).toEqual(['A traveller: Bram stopped for me when I could not stand. This is for you.', `coins ${TRAVELLER.purse}`]);
		g.enter('market-street');
		g.enter(START_ROOM);
		g.run(2);
		g.next('Finn');
		g.enter(START_ROOM);
		g.run(2);
		expect(g.log).toHaveLength(2);
	});

	it('keeps their thanks until the ancestor’s letter has been read (#726)', () => {
		const g = setup();
		const prompt = g.find();
		g.run(1);
		prompt.interact();
		g.next('Edda');
		g.log.length = 0;
		g.enter(START_ROOM);
		g.stand(TRAVELLER.home);
		g.bus.emit('doorstep:stage', { stage: 'letter' });
		g.run(2);
		g.bus.emit('doorstep:stage', { stage: 'line' });
		g.run(2);
		expect(g.log).toEqual([]);
		g.bus.emit('doorstep:stage', { stage: null });
		g.run(2);
		expect(g.log).toHaveLength(2);
	});

	it('leaves a cairn where nobody stopped, with one line and no purse', () => {
		const g = setup();
		g.find();
		const room = g.entities.currentRoomId!;
		g.next('Edda');
		g.log.length = 0;
		g.enter(START_ROOM);
		g.stand(TRAVELLER.home);
		g.run(2);
		expect(g.log).toEqual([]);
		for (let i = 0; i < 2; i++) {
			g.enter(room);
			g.stand(g.slice().traveller!);
			g.run(1);
		}
		expect(g.log.filter((l) => l.startsWith('-: A traveller rests here'))).toHaveLength(1);
		expect(g.prompt()).toBeUndefined();
	});

	const stays = (roomId: string) => ({ name: 'Reedhorn', kind: 'rusher' as const, roomId, spawnId: STAYED_ID, heirName: 'Aldric', generation: 1, relicId: null });
	const gap = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);

	it('sits down clear of an ambusher that stayed in the room (#715)', () => {
		const g = setup();
		const [roomId, stateId] = ['stag-approach', 'fallen'] as const;
		const room = ROOMS[roomId]!;
		g.kingdom.update((s) => void (s.grudge = stays(roomId)));
		const thief = () => stayedSpot(room, stateId, g.kingdom.get(), g.kingdom.get().seed)!;
		// A family for whom the usual seat is beside it, and another is to be had.
		const beside = (seed: number) => gap(seatFor(room, stateId, seed, () => true)!, thief()) < 3 && !!seatFor(room, stateId, seed, () => true, thief());
		let seed = 1;
		do g.kingdom.update((s) => void (s.seed = seed));
		while (!beside(seed) && ++seed < 60);
		expect(seed).toBeLessThan(60);
		const at = thief();
		for (let i = 0; i < 12 && !g.at(); i++) {
			Object.assign(g.slice(), { rooms: 9, done: false, traveller: null, met: { ambush: g.kingdom.get().generation, runaway: g.kingdom.get().generation, traveller: -20 } });
			g.enter(roomId, stateId);
		}
		expect(gap(g.at()!, at)).toBeGreaterThanOrEqual(3);
	});

	it('is looked for again where an ambusher has come to stay beside the grave', () => {
		const g = setup();
		g.find();
		const roomId = g.entities.currentRoomId!;
		g.next('Edda');
		g.enter(roomId);
		const before = g.at()!;
		g.kingdom.update((s) => void (s.grudge = stays(roomId)));
		const thief = stayedSpot(ROOMS[roomId]!, 'base', g.kingdom.get(), g.kingdom.get().seed)!;
		// Nobody moves for one that keeps its distance.
		g.enter(roomId);
		expect(g.at()).toEqual(before);
		g.slice().traveller!.rest = { stateId: 'base', at: { x: thief.x + 1, z: thief.z } };
		g.enter(roomId);
		expect(gap(g.at()!, thief)).toBeGreaterThanOrEqual(3);
	});
});

describe('where the thankful traveller waits', () => {
	const { home } = TRAVELLER;
	const off = (p: { x: number; z: number }) => Math.hypot(p.x - home.x, p.z - home.z);
	const village = ROOMS[START_ROOM]!;

	it('is clear of both coin signs, which would stand over their head (#700)', () => {
		for (const { id } of VILLAGE_PROJECTS) expect(off(signSpot(id)), id).toBeGreaterThanOrEqual(1.5);
	});

	it('is clear of the lamp posts, the doorstep, the villagers and everything else in the square', () => {
		for (const p of PATH_POSTS) expect(off(p)).toBeGreaterThanOrEqual(1.5);
		const { props, npcs = [] } = village.states.base;
		for (const p of [village.spawn, village.tellBoard!, ...npcs, ...props]) expect(off(p), JSON.stringify(p)).toBeGreaterThanOrEqual(1.5);
		expect(floorSpots(village, village.states.base).some((p) => off(p) < 0.5)).toBe(true);
	});
});

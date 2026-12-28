import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents, SurpriseKind } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { createSurprisesSystem } from '.';
import { ROOMS, arrival } from '../world/rooms';
import { SURPRISE, pickSurprise, roomsBefore, type SurprisesSlice } from './rules';

/** As in player/tuning.ts. */
const RUN_SPEED = 7;

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(storage, bus, 'k', 2);
	entities.player = { position: new Vector3(), velocity: new Vector3(), controllable: true } as unknown as PlayerHandle;
	const heir = { id: 'player', team: 'player' as const, kind: 'player' as const, subkind: 'heir', roomId: '', radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x: 0, y: 0, z: 0 }) };
	entities.damageables.add(heir);
	const system = createSurprisesSystem();
	const time = { speed: 1 };
	const debug = new Debug();
	system.init({ bus, entities, kingdom, time, debug } as unknown as GameContext);
	const log: string[] = [];
	bus.on('surprise:warned', () => log.push('warned'));
	const ready: string[] = [];
	bus.on('doors:ready', ({ roomId }) => ready.push(roomId));
	bus.on('doors:shut', ({ shut }) => log.push(shut ? 'shut' : 'open'));
	bus.on('surprise:called-off', () => log.push('called off'));
	bus.on('surprise:ended', ({ won }) => log.push(won ? 'won' : 'over'));
	bus.on('heal:request', () => log.push('heal'));
	const foes: (() => void)[] = [];
	bus.on('enemy:reinforce', ({ roomId, spawns }) => {
		log.push(`wave ${spawns.length}`);
		for (const s of spawns) foes.push(entities.damageables.add({ ...heir, id: `${roomId}:${s.id}`, team: 'enemy', kind: 'enemy', subkind: s.kind, roomId, health: 1 }));
	});
	return {
		log,
		ready,
		bus,
		time,
		heir,
		debug,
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
		flown: () => (debug.snapshot().surprise as { ambush: { flown: boolean } | null }).ambush?.flown,
		clear: () => foes.splice(0).forEach((off) => off()),
	};
}

/** Walk far enough that the next room may hold it, then into that room. */
function walkTo(g: ReturnType<typeof setup>, last = 'mushroom-ring') {
	const { seed, generation } = g.kingdom.get();
	for (let i = 0; i < roomsBefore(seed, generation); i++) g.enter(i % 2 ? 'woodcutter-camp' : 'thorn-maze');
	expect(g.log).toEqual([]);
	g.enter(last);
}

describe('an ambush', () => {
	it('shuts the doors, sends two waves, then opens them and gives a heart back', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.quiet + 0.1);
		expect(g.log).toEqual(['warned']);
		g.run(SURPRISE.dread);
		expect(g.log).toEqual(['warned', 'shut']);
		g.run(SURPRISE.warning);
		expect(g.log).toEqual(['warned', 'shut', 'wave 2']);
		g.run(3);
		g.clear();
		g.run(SURPRISE.between + 0.1);
		expect(g.log).toEqual(['warned', 'shut', 'wave 2', 'wave 1']);
		g.clear();
		g.run(0.1);
		expect(g.log.slice(4)).toEqual(['open', 'heal', 'won']);
	});

	it('brings a new family\'s waves on a first look at the river, and the forest\'s bigger ones at the same danger (#783)', () => {
		const waves = (roomId: string) => {
			const g = setup();
			g.kingdom.update((k) => void (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
			walkTo(g, roomId);
			g.run(SURPRISE.quiet + SURPRISE.dread + SURPRISE.warning + 0.2);
			g.clear();
			g.run(SURPRISE.between + 0.1);
			return g.log.filter((l) => l.startsWith('wave'));
		};
		expect(waves('mushroom-ring')).toEqual(['wave 2', 'wave 3']);
		expect(waves('mill-race')).toEqual(['wave 2', 'wave 1']);
	});

	it('comes once in a life, not again after a reload, and not twice running in one room', () => {
		const storage = new MemoryStorage();
		const g = setup(storage);
		walkTo(g);
		g.run(2);
		const again = setup(storage);
		for (let i = 0; i < 12; i++) {
			again.enter(i % 2 ? 'woodcutter-camp' : 'mushroom-ring');
			again.run(2);
		}
		expect(again.log).toEqual([]);

		again.kingdom.update((s) => void s.generation++);
		// As if a traveller had sat there: an ambush never follows an ambush.
		again.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null })).last!.event = 'traveller';
		const { seed, generation } = again.kingdom.get();
		for (let i = 0; i < roomsBefore(seed, generation) + 3; i++) {
			again.enter('mushroom-ring');
			again.run(2);
		}
		expect(again.log).toEqual([]);
		again.enter('woodcutter-camp');
		again.run(SURPRISE.quiet + SURPRISE.dread + 0.2);
		expect(again.log).toEqual(['warned', 'shut']);
	});

	it('waits for the room to be clear, the heir to be away from the doors, and two hearts', () => {
		const g = setup();
		// Had they met anything else last, a runaway would come for a hurt heir instead.
		g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null })).last = { event: 'runaway', roomId: 'weir' };
		walkTo(g);
		const off = g.entities.damageables.add({ ...g.heir, id: 'mushroom-ring:a', team: 'enemy', kind: 'enemy', roomId: 'mushroom-ring' });
		g.run(2);
		expect(g.log).toEqual([]);
		off();
		g.heir.health = 1;
		g.run(2);
		expect(g.log).toEqual([]);
		g.heir.health = 3;
		g.run(SURPRISE.quiet + SURPRISE.dread + 0.2);
		expect(g.log).toEqual(['warned', 'shut']);
	});

	it('never locks an heir in: the doors open when time is up, or when they leave', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.limit + 2);
		expect(g.log.slice(-2)).toEqual(['open', 'over']);
		const h = setup();
		walkTo(h);
		h.run(SURPRISE.quiet + SURPRISE.dread + 0.2);
		h.enter('woodcutter-camp');
		expect(h.log).toEqual(['warned', 'shut', 'open', 'over']);
	});

	it('leaves an heir alone at a shrine or a chest, and while they read what it gave them', () => {
		const g = setup();
		walkTo(g);
		let full = true;
		g.entities.interactables.add({ id: 'mushroom-ring:chest', roomId: 'mushroom-ring', position: () => ({ x: 0.8, y: 0, z: 0 }), radius: 1.6, prompt: '', enabled: () => full, interact: () => {} });
		g.run(4);
		expect(g.log).toEqual([]);
		full = false;
		g.bus.emit('chest:opened', { chestId: 'chest', kind: 'shrine', roomId: 'mushroom-ring', position: { x: 0.8, y: 0, z: 0 } });
		g.run(SURPRISE.reading - 0.5);
		expect(g.log).toEqual([]);
		g.run(1);
		expect(g.log).toEqual(['warned']);
	});

	it('slams the doors early on an heir who runs for one, and lets go of one who got out before that', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.quiet + 0.1);
		const room = ROOMS['mushroom-ring']!;
		const door = arrival(room, room.doors[0]!);
		g.entities.player!.position.set(door.x, 0, door.z);
		g.run(0.05);
		expect(g.log).toEqual(['warned', 'shut']);

		const h = setup();
		walkTo(h);
		h.run(SURPRISE.quiet + 0.1);
		h.enter('woodcutter-camp');
		expect(h.log).toEqual(['warned', 'called off']);
		h.run(SURPRISE.quiet + SURPRISE.dread + SURPRISE.warning + 0.2);
		expect(h.log).toEqual(['warned', 'called off', 'warned', 'shut', 'wave 2']);
	});

	it('starts only far enough from a door that an heir who runs for one still sees the birds go up first', () => {
		const g = setup();
		walkTo(g);
		const room = ROOMS['mushroom-ring']!;
		const door = arrival(room, room.doors[0]!);
		const inward = Math.sign(-door.z || -1);
		const at = (gap: number) => g.entities.player!.position.set(door.x, 0, door.z + inward * gap);
		at(SURPRISE.startGap - 0.1);
		g.run(3);
		expect(g.log).toEqual([]);
		at(SURPRISE.startGap + 0.05);
		g.run(SURPRISE.quiet + 0.05);
		expect(g.log).toEqual(['warned']);
		// Straight for the door, as fast as an heir runs.
		let gap: number = SURPRISE.startGap;
		let dread = 0;
		while (!g.log.includes('shut') && dread < 3) {
			at((gap -= RUN_SPEED / 60));
			g.run(1 / 60);
			dread += 1 / 60;
		}
		expect(dread).toBeGreaterThan(SURPRISE.hush);
	});

	it('sends the birds up at the same moment for an heir who dashes at a door before they fly', () => {
		const g = setup();
		walkTo(g);
		while (!g.log.length) g.run(1 / 60);
		const room = ROOMS['mushroom-ring']!;
		const door = arrival(room, room.doors[0]!);
		g.entities.player!.position.set(door.x, 0, door.z);
		g.run(SURPRISE.hush - 0.1);
		expect(g.log).toEqual(['warned', 'shut']);
		expect(g.flown()).toBe(false);
		g.run(0.15);
		expect(g.flown()).toBe(true);
		expect(g.log).toEqual(['warned', 'shut']);
	});

	it('gives the whole dread before the first wave, even when the doors slam early', () => {
		const g = setup();
		walkTo(g);
		g.run(SURPRISE.quiet + 0.1);
		const room = ROOMS['mushroom-ring']!;
		const door = arrival(room, room.doors[0]!);
		g.entities.player!.position.set(door.x, 0, door.z);
		g.run(SURPRISE.dread);
		expect(g.log).toEqual(['warned', 'shut']);
		g.run(SURPRISE.warning + 0.1);
		expect(g.log).toEqual(['warned', 'shut', 'wave 2']);
	});

	const upTo = (g: ReturnType<typeof setup>, what: string) => {
		for (let t = 0; t < 10 && !g.log.includes(what); t += 0.05) g.run(0.05);
		expect(g.log).toContain(what);
	};

	it('holds its breath through a cutscene, whether that starts before the slam or after it', () => {
		for (const last of ['warned', 'shut']) {
			const g = setup();
			walkTo(g);
			upTo(g, last);
			const before = [...g.log];
			g.bus.emit('cinematic:started', { id: 'seal' });
			g.run(6);
			expect(g.log, `after ${last}`).toEqual(before);
			g.bus.emit('cinematic:ended', { id: 'seal' });
			g.run(SURPRISE.dread + SURPRISE.warning + 0.2);
			expect(g.log.at(-1), `after ${last}`).toBe('wave 2');
		}
	});

	it('does not begin during a cutscene or the card between lives', () => {
		const g = setup();
		walkTo(g);
		g.bus.emit('cinematic:started', { id: 'stash' });
		g.run(3);
		g.bus.emit('generation:started', { generation: 1, heirName: 'A', changedRooms: [] });
		g.bus.emit('cinematic:ended', { id: 'stash' });
		g.run(3);
		expect(g.log).toEqual([]);
		g.bus.emit('intro:finished', { generation: 1 });
		g.run(1);
		expect(g.log).toEqual(['warned']);
	});

	it('lets the heir go if they fall below two hearts before a wave is due', () => {
		const g = setup();
		walkTo(g);
		upTo(g, 'shut');
		g.heir.health = 1;
		g.run(2);
		expect(g.log).toEqual(['warned', 'shut', 'open', 'over']);

		const h = setup();
		walkTo(h);
		upTo(h, 'wave 2');
		h.heir.health = 1;
		h.clear();
		h.run(2);
		expect(h.log).toEqual(['warned', 'shut', 'wave 2', 'open', 'over']);
	});

	it('says so when it is called off before the doors slam: the heir is too hurt, or a cutscene outlasts it', () => {
		const g = setup();
		walkTo(g);
		upTo(g, 'warned');
		g.heir.health = 1;
		g.run(0.1);
		expect(g.log).toEqual(['warned', 'called off']);

		const h = setup();
		walkTo(h);
		upTo(h, 'warned');
		h.bus.emit('cinematic:started', { id: 'endless' });
		h.run(SURPRISE.limit + 0.1);
		expect(h.log).toEqual(['warned', 'called off']);
	});

	it('counts its limit in real seconds, whatever the game speed', () => {
		const g = setup();
		g.time.speed = 0.5;
		walkTo(g);
		upTo(g, 'wave 2');
		// Half a game second passes in each real one.
		g.run(SURPRISE.limit / 2 - 3);
		expect(g.log.at(-1)).toBe('wave 2');
		g.run(3);
		expect(g.log.slice(-2)).toEqual(['open', 'over']);
	});

	it('opens the doors when nobody has come near the heir for a while, unless someone is attacking from afar', () => {
		for (const shooting of [false, true]) {
			const g = setup();
			walkTo(g);
			upTo(g, 'wave 2');
			for (const d of g.entities.damageables.all()) if (d.kind === 'enemy') d.position = () => ({ x: 7, y: 0, z: 7 });
			// They can walk over: it is no matter of water between them.
			g.run(SURPRISE.apart + 2);
			expect(g.log).not.toContain('open');
			for (let t = 0; t < SURPRISE.idle + 2; t++) {
				if (shooting) g.bus.emit('enemy:telegraph', { id: 'a', position: { x: 7, y: 0, z: 7 }, durationMs: 600 } as never);
				g.run(1);
			}
			expect(g.log.includes('open'), `shooting ${shooting}`).toBe(!shooting);
		}
	});

	/** A family with the first seal and two finds: danger level 1. */
	const grown = (g: ReturnType<typeof setup>) => g.kingdom.update((s) => {
		s.items = ['founders-gauntlets', 'ember-charm'];
		s.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' };
	});

	it('sends the second wave while one of the first still stands, once the family has grown', () => {
		for (const more of [false, true]) {
			const g = setup();
			if (more) grown(g);
			walkTo(g);
			upTo(g, 'wave 2');
			const first = g.entities.damageables.all().find((d) => d.kind === 'enemy')!;
			first.health = 0;
			g.run(SURPRISE.between + 0.2);
			expect(g.log.slice(3), `grown ${more}`).toEqual(more ? ['wave 3'] : []);
			// It isn't won while anyone of either wave stands.
			for (const d of g.entities.damageables.all()) if (d.kind === 'enemy' && d.id.includes('wave-2')) d.health = 0;
			g.run(1);
			expect(g.log).not.toContain('won');
			g.clear();
			g.run(more ? 0.2 : SURPRISE.between + 0.2);
			if (more) expect(g.log.at(-1)).toBe('won');
		}
	});

	it('springs past an enemy across the water, and is won with them still there, but not past one who can come over', () => {
		for (const [at, springs] of [[{ x: 8.5, y: 0, z: 2 }, true], [{ x: -6.5, y: 0, z: 5 }, false]] as const) {
			const g = setup();
			walkTo(g, 'weir');
			g.entities.player!.position.set(-8.5, 0, 5);
			g.entities.damageables.add({ ...g.heir, id: 'weir:islet-caster', team: 'enemy', kind: 'enemy', roomId: 'weir', position: () => at });
			g.run(4);
			expect(g.log.includes('shut'), JSON.stringify(at)).toBe(springs);
			if (!springs) continue;
			g.clear();
			g.run(SURPRISE.between + 0.2);
			g.clear();
			g.run(0.2);
			expect(g.log.at(-1)).toBe('won');
		}
	});

	it('follows an heir who dashes over a gap in the dread: nobody is left waiting on the bank they came from', () => {
		for (const wait of [0.4, SURPRISE.dread + 0.2]) {
			const g = setup();
			const came: number[] = [];
			g.bus.on('enemy:reinforce', ({ spawns }) => came.push(...spawns.map((s) => s.x)));
			walkTo(g, 'weir');
			g.entities.player!.position.set(3, 0, 2);
			g.run(SURPRISE.quiet + 0.1);
			expect(g.log).toEqual(['warned']);
			g.run(wait);
			// Over the tailrace, to the west bank.
			g.entities.player!.position.set(-8, 0, 1);
			g.run(3);
			expect(came.length, `after ${wait}`).toBeGreaterThan(0);
			for (const x of came) expect(x, `after ${wait}`).toBeLessThan(-4.75);
		}
	});

	it('waits for a dash to end before anyone lands, and then judges the heir by the bank they came down on (#782)', () => {
		const g = setup();
		const came: number[] = [];
		g.bus.on('enemy:reinforce', ({ spawns }) => came.push(...spawns.map((s) => s.x)));
		walkTo(g, 'weir');
		const heir = g.entities.player as { position: Vector3; dashing: boolean };
		heir.position.set(3, 0, 2);
		upTo(g, 'shut');
		// The wave falls due in the middle of a dash over the tailrace, still by the old bank.
		heir.dashing = true;
		heir.position.set(-3.2, 0, 1);
		g.run(SURPRISE.warning + 0.1);
		expect(came).toEqual([]);
		heir.position.set(-8, 0, 1);
		heir.dashing = false;
		g.run(SURPRISE.between + 0.2);
		expect(came.length).toBeGreaterThan(0);
		for (const x of came) expect(x).toBeLessThan(-4.75);
	});

	it('opens the doors soon when everyone left is across the water, but not under fire from there (#782)', () => {
		for (const [subkind, opens] of [['rusher', true], ['caster', false]] as const) {
			const g = setup();
			walkTo(g, 'weir');
			g.entities.player!.position.set(3, 0, 2);
			upTo(g, 'wave 2');
			g.entities.player!.position.set(-8, 0, 4);
			for (const d of g.entities.damageables.all()) if (d.kind === 'enemy') Object.assign(d, { subkind, position: () => ({ x: 3, y: 0, z: 2 }) });
			for (let t = 0; t < SURPRISE.apart + 1.5; t++) {
				// A rusher's lunge at the water's edge harms nobody; a bolt does.
				const { id } = g.entities.damageables.all().find((d) => d.kind === 'enemy')!;
				if (t % 3 === 0) g.bus.emit('enemy:telegraph', { id, position: { x: 3, y: 0, z: 2 }, durationMs: 600 });
				g.run(1);
			}
			expect(g.log.slice(-2), subkind).toEqual(opens ? ['open', 'over'] : ['shut', 'wave 2']);
		}
	});

	it('gives an heir who dashes back to them the whole of that time again', () => {
		const g = setup();
		walkTo(g, 'weir');
		g.entities.player!.position.set(3, 0, 2);
		upTo(g, 'wave 2');
		g.entities.player!.position.set(-8, 0, 4);
		for (const d of g.entities.damageables.all()) if (d.kind === 'enemy') d.position = () => ({ x: 3, y: 0, z: 2 });
		g.run(SURPRISE.apart - 1.5);
		g.entities.player!.position.set(3, 0, 5);
		g.run(1.5);
		g.entities.player!.position.set(-8, 0, 4);
		g.run(SURPRISE.apart - 1.5);
		expect(g.log).not.toContain('open');
		g.run(3);
		expect(g.log.slice(-2)).toEqual(['open', 'over']);
	});

	it('stays away for good from an heir who has had another surprise', () => {
		const g = setup();
		g.bus.emit('surprise:started', { event: 'ebb', roomId: 'willow-gate', generation: g.kingdom.get().generation });
		for (let i = 0; i < 12; i++) {
			g.enter(i % 2 ? 'woodcutter-camp' : 'mushroom-ring');
			g.run(3);
		}
		expect(g.log).toEqual([]);
		// The next heir's is another kind, in another room.
		expect(g.kingdom.slice('surprises', () => ({}))).toMatchObject({ last: { event: 'ebb', roomId: 'willow-gate' } });
	});

	it('takes walking into the next room as having read about a gift', () => {
		const g = setup();
		walkTo(g, 'thorn-maze');
		g.bus.emit('item:granted', { itemId: 'ember-charm', source: 'chest' });
		g.enter('mushroom-ring');
		g.run(SURPRISE.quiet + 0.1);
		expect(g.log).toEqual(['warned']);
	});

	it('works on a save from before there were surprises', () => {
		const storage = new MemoryStorage();
		const old = setup(storage);
		old.kingdom.update((k) => void delete k.systems.surprises);
		old.kingdom.save();
		const g = setup(storage);
		walkTo(g);
		upTo(g, 'shut');
	});
});

describe('a surprise due where the family met one like it', () => {
	/** An heir due an ambush, and what is armed as they walk into the mushroom ring. */
	const armed = (recent: SurprisesSlice['recent'], met = { ambush: 1, traveller: 8, runaway: 8 }) => {
		const g = setup();
		g.kingdom.update((s) => void (s.generation = 9));
		g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms: 3, done: false, last: recent![0]!, recent, met }));
		g.enter('mushroom-ring');
		const { armed: roomId, kind } = g.debug.snapshot().surprise as { armed: string | null; kind: string };
		return roomId && kind;
	};
	const ring = 'mushroom-ring';

	it('is the other kind that may come there, or waits for the next room', () => {
		expect(armed([{ event: 'traveller', roomId: 'weir' }, { event: 'ambush', roomId: 'weir' }])).toBe('ambush');
		expect(armed([{ event: 'traveller', roomId: 'weir' }, { event: 'ambush', roomId: ring }])).toBe('runaway');
		expect(armed([{ event: 'runaway', roomId: 'weir' }, { event: 'ambush', roomId: ring }])).toBe(null);
		expect(armed([{ event: 'traveller', roomId: 'weir' }, { event: 'ambush', roomId: ring }, { event: 'runaway', roomId: ring }])).toBe(null);
	});

	it('is a traveller, late in the life of an heir nothing else can come to, even after another one', () => {
		for (const [rooms, health, comes] of [[SURPRISE.late - 1, 1, null], [SURPRISE.late, 1, 'traveller'], [SURPRISE.late, 3, 'traveller']] as const) {
			const g = setup();
			g.heir.health = health;
			g.kingdom.update((s) => void (s.generation = 9));
			const slice = g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms, done: false, last: { event: 'traveller', roomId: 'weir' }, recent: [{ event: 'traveller', roomId: 'weir' }, { event: 'runaway', roomId: ring }], met: { ambush: 1, traveller: 8, runaway: 8 } }));
			g.entities.damageables.add({ ...g.heir, id: `${ring}:a`, team: 'enemy', kind: 'enemy', roomId: ring });
			g.enter(ring);
			g.run(2);
			expect(slice.done ? slice.last : null, `${rooms} ${health}`).toEqual(comes && { event: comes, roomId: ring });
		}
	});

	it('says something else than the last time, at the doors too', () => {
		const g = setup();
		const said: string[] = [];
		g.bus.on('bark:show', ({ text }) => said.push(text));
		g.bus.on('doors:shut', ({ shut, line }) => shut && said.push(line!));
		for (const roomId of ['mushroom-ring', 'woodcutter-camp']) {
			g.kingdom.update((s) => void (s.generation += 8));
			Object.assign(g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null })), { generation: g.kingdom.get().generation, rooms: 3, done: false, last: { event: 'traveller', roomId: 'weir' }, met: { runaway: g.kingdom.get().generation, traveller: g.kingdom.get().generation } });
			g.enter(roomId);
			g.run(SURPRISE.quiet + SURPRISE.dread + 0.2);
		}
		expect(said).toHaveLength(4);
		expect(new Set(said).size).toBe(4);
	});
});

describe('a runaway due where it can hardly run', () => {
	const due = (roomId: string, last: SurpriseKind | null, health: number) => {
		const g = setup();
		// The runaway is overdue, whatever chance says.
		g.kingdom.update((s) => void (s.generation = 9));
		g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms: 3, done: false, last: last && { event: last, roomId: 'weir' }, met: { ambush: 8, traveller: 8, runaway: 1 } }));
		g.heir.health = health;
		g.enter(roomId);
		g.run(SURPRISE.quiet + SURPRISE.dread + 0.2);
		return g.log;
	};

	it('gives way to an ambush for an heir fit to fight, unless the family met one last', () => {
		expect(due('mossy-bridge', null, 3)).toEqual(['warned', 'shut']);
		expect(due('mossy-bridge', 'traveller', 3)).toEqual(['warned', 'shut']);
		expect(due('mossy-bridge', 'traveller', 1)).toEqual([]);
		expect(due('mossy-bridge', 'ambush', 3)).toEqual([]);
		expect(due('mushroom-ring', 'traveller', 3)).toEqual([]);
	});

	it('is not what a hurt heir due an ambush is left with: somebody sits by the way', () => {
		const g = setup();
		g.kingdom.update((s) => void (s.generation = 9));
		const slice = g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms: 3, done: false, last: null, met: { ambush: 1, traveller: 8, runaway: 8 } }));
		g.heir.health = 1;
		g.enter('mossy-bridge');
		g.run(0.5);
		expect(slice.last).toEqual({ event: 'traveller', roomId: 'mossy-bridge' });
	});

	it('is no ambush on Heron island, which has its own fight: it stays due and comes in the next room', () => {
		const g = setup();
		const slice = g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 1, rooms: 3, done: false, last: { event: 'runaway', roomId: 'mill-race' } }));
		let seed = 1;
		while (pickSurprise(seed, 1, null) !== 'ambush') seed++;
		g.kingdom.update((s) => void (s.seed = seed));
		g.enter('heron-island');
		g.run(3);
		expect([g.log, g.ready]).toEqual([[], []]);
		expect(slice).toMatchObject({ last: { event: 'runaway' }, done: false });
		g.enter('weir');
		g.run(3);
		expect(g.log).toEqual(['warned', 'shut', 'wave 2']);
	});

	it('is no ambush in a runaway’s stead there either: a traveller sits there', () => {
		const g = setup();
		g.kingdom.update((s) => void (s.generation = 9));
		const slice = g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms: 3, done: false, last: null, met: { ambush: 8, traveller: 8, runaway: 1 } }));
		g.enter('heron-island');
		g.run(3);
		expect([g.log, g.ready]).toEqual([[], []]);
		expect(slice.last).toEqual({ event: 'traveller', roomId: 'heron-island' });
	});

	it('never seats a traveller for the family’s first heir, however hurt: their ambush stays due', () => {
		const g = setup();
		const slice = g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 1, rooms: 3, done: false, last: null }));
		g.heir.health = 1;
		// Until chance has an ambush for a first heir.
		let seed = 1;
		while (pickSurprise(seed, 1, null) !== 'ambush') seed++;
		g.kingdom.update((s) => void (s.seed = seed));
		g.enter('mossy-bridge');
		g.run(0.5);
		expect(slice.traveller).toBeUndefined();
		expect(slice).toMatchObject({ last: null, done: false });
	});

	it('has the planks for the doors ready where an ambush may come in its stead', () => {
		const g = setup();
		const next = () => {
			g.kingdom.update((s) => void (s.generation = 9));
			Object.assign(g.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 9, rooms: 3, done: false, last: null })), { generation: 9, rooms: 3, done: false, last: null, met: { ambush: 8, traveller: 8, runaway: 1 } });
		};
		next();
		g.enter('mushroom-ring');
		expect(g.ready).toEqual([]);
		next();
		g.enter('mossy-bridge');
		expect(g.ready).toEqual(['mossy-bridge']);
	});
});

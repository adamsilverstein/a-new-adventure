import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { type Damageable, Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ambushWave, arrival, cutOff, ROOMS } from './rooms';
import { dangerSpawns } from './rooms/danger';
import { boatIn, createBoat, ROW } from './boat';
import { BOAT, ROWED_PAST } from './rooms/boats';
import { inRect } from './geometry';

function setup({ still = false } = {}) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'boat', 1);
	const entities = new Entities();
	const player = { position: new Vector3(), facing: new Vector3(), controllable: true, teleport: (p: { x: number; z: number }) => void player.position.set(p.x, 0, p.z) } as unknown as PlayerHandle;
	entities.player = player;
	const log: string[] = [];
	const rings: { x: number; z: number; strength: number }[] = [];
	let held = false;
	bus.on('bark:show', ({ id }) => log.push(id));
	bus.on('cinematic:request', ({ id }) => log.push(id));
	const boat = createBoat({ bus, kingdom, entities } as unknown as GameContext, (to, at) => {
		bus.emit('room:exited', { roomId: entities.currentRoomId! });
		log.push(`to ${to}`);
		walkIn(to);
		player.position.set(at.x, 0, at.z);
	}, () => held, () => still, (x, z, strength) => rings.push({ x, z, strength }));
	const walkIn = (roomId: string) => {
		entities.currentRoomId = roomId;
		boat.enter(roomId, null);
	};
	return {
		bus, kingdom, entities, player, log, rings, boat, walkIn,
		hold: (on: boolean) => (held = on),
		/** Heir 1 has been to the hut, and this is the next. */
		knows() {
			kingdom.visit('fishers-hut');
			kingdom.update((s) => void s.generation++);
		},
		seat: () => entities.interactables.all()[0],
		row(seconds: number) {
			for (let t = 0; t < seconds; t += 1 / 60) boat.step(1 / 60);
		},
	};
}

describe("where Minnow's boat lies", () => {
	it('is clear of everything that stands there, in every state, and sets the heir down on dry open ground', () => {
		for (const [roomId, { block, arrive, to }] of Object.entries(BOAT)) {
			const room = ROOMS[roomId]!;
			expect(BOAT[to]!.to).toBe(roomId);
			for (const [id, state] of Object.entries(room.states)) {
				for (const b of state.blocks) {
					const over = Math.abs(b.x - block.x) < (b.w + block.w) / 2 && Math.abs(b.z - block.z) < (b.d + block.d) / 2;
					if (over) expect(['water', 'gap'], `${roomId}/${id} ${b.id}`).toContain(b.kind);
					expect(inRect(arrive, b, -0.45), `${roomId}/${id} arrival in ${b.id}`).toBe(false);
				}
				for (const p of [...state.props, ...(state.npcs ?? [])]) {
					expect(inRect(p, block, -0.9), `${roomId}/${id} ${p.id}`).toBe(false);
					expect(Math.hypot(p.x - arrive.x, p.z - arrive.z)).toBeGreaterThan(1.4);
				}
				for (const s of state.spawns) {
					expect(inRect(s, block, -0.6), `${roomId}/${id} ${s.id}`).toBe(false);
					// As far as an ambush keeps.
					expect(Math.hypot(s.x - arrive.x, s.z - arrive.z)).toBeGreaterThan(4.5);
				}
			}
			for (const d of room.doors) expect(inRect(arrival(room, d), block, -1)).toBe(false);
		}
	});

	it('is the hut, and the willow gate once an earlier heir has been to the hut', () => {
		const g = setup();
		expect(boatIn(g, 'fishers-hut')).not.toBeNull();
		expect(boatIn(g, 'willow-gate')).toBeNull();
		g.kingdom.visit('fishers-hut');
		expect(boatIn(g, 'willow-gate')).toBeNull();
		g.knows();
		expect(boatIn(g, 'willow-gate')).not.toBeNull();
		expect(boatIn(g, 'weir')).toBeNull();
	});
});

describe('rowing', () => {
	it('takes the heir to the other end, both ways, and a first heir has to walk back', () => {
		const g = setup();
		g.walkIn('fishers-hut');
		expect(g.seat()!.enabled()).toBe(false);
		g.knows();
		g.walkIn('willow-gate');
		g.seat()!.interact();
		expect(g.log).toEqual(['boat:row']);
		g.row(ROW.seconds / 2);
		expect(g.boat.rowing()).toBe(true);
		// They look back at the bank they leave.
		expect(g.player.facing.z).toBeGreaterThan(0.9);
		g.row(ROW.seconds / 2 + 0.05);
		expect(g.log).toEqual(['boat:row', 'to fishers-hut']);
		expect([g.boat.rowing(), g.boat.dark()]).toEqual([false, 0]);
		// Two pulls, a ring for each blade, and a softer wake.
		const blades = g.rings.filter((r) => r.strength > ROW.soft);
		expect(blades).toHaveLength(4);
		expect(blades[0]!.x + blades[1]!.x).toBeCloseTo(2 * BOAT['willow-gate']!.block.x, 0);
		expect(g.rings.length).toBeGreaterThan(8);
		g.seat()!.interact();
		g.row(ROW.seconds + 0.05);
		expect(g.log.slice(2)).toEqual(['boat:row', 'to willow-gate']);
	});

	it('is over at once when skipped, and under reduced motion', () => {
		const g = setup();
		g.knows();
		g.walkIn('willow-gate');
		g.seat()!.interact();
		g.row(0.2);
		g.bus.emit('cinematic:skipped', { id: 'boat:row' });
		expect(g.log).toEqual(['boat:row', 'to fishers-hut']);
		const h = setup({ still: true });
		h.knows();
		h.walkIn('willow-gate');
		h.seat()!.interact();
		expect(h.log).toEqual(['to fishers-hut']);
	});

	it('waits for shut doors and the river’s wave to be over', () => {
		const g = setup();
		g.knows();
		g.walkIn('willow-gate');
		g.player.position.set(1.6, 0, -1.4);
		g.hold(true);
		g.seat()!.interact();
		expect(g.log).toEqual(['boat.held']);
		g.hold(false);
		g.bus.emit('surprise:warned', { event: 'ebb', roomId: 'willow-gate', seconds: 1 });
		expect(g.seat()!.enabled()).toBe(false);
		g.bus.emit('surprise:ended', { event: 'ebb', roomId: 'willow-gate', generation: 2, won: true });
		expect(g.seat()!.enabled()).toBe(true);
	});

	const foe = (roomId: string, { x, z }: { x: number; z: number }) => ({ id: `${roomId}:${x},${z}`, kind: 'enemy', subkind: 'rusher', roomId, position: () => ({ x, y: 0, z }), radius: 0.4, awake: () => false, maxHealth: 3, health: 3 }) as Damageable;

	it('is no way past an enemy: nobody rows until everyone on their bank is beaten, whether they have woken or not', () => {
		const g = setup();
		g.knows();
		const rusher = foe('willow-gate', { x: 2.9, z: -2.5 });
		g.entities.damageables.add(rusher);
		g.walkIn('willow-gate');
		g.player.position.set(1.6, 0, -1.4);
		expect(g.seat()!.enabled()).toBe(false);
		expect(g.seat()!.waits!()).toBe(true);
		rusher.health = 0;
		expect(g.seat()!.enabled()).toBe(true);
		expect(g.seat()!.waits!()).toBe(false);
		// Nobody waits for those in another room, or across the water, who can't be got at.
		g.entities.damageables.add(foe('weir', { x: 0, z: 0 }));
		g.entities.damageables.add(foe('willow-gate', { x: 3, z: -7.6 }));
		expect(g.seat()!.enabled()).toBe(true);
		g.seat()!.interact();
		expect(g.log).toEqual(['boat:row']);
	});

	it('can always be freed: whoever keeps it can be walked to from beside it, in every state and with an ambush', () => {
		for (const [roomId, { block }] of Object.entries(BOAT)) {
			const room = ROOMS[roomId]!;
			const heir = { x: block.x, z: block.z + ROW.beside };
			for (const stateId of Object.keys(room.states)) {
				expect(cutOff(room, stateId, heir, [{ x: 3, z: -7.6 }]), `${roomId}/${stateId}: the far bank`).toBe(true);
				for (const seed of [1, 2, 3])
					for (const level of [0, 1, 2, 3]) {
						const there = [...room.states[stateId]!.spawns, ...dangerSpawns(room, stateId, level, seed), ...[0, 1].flatMap((wave) => ambushWave(room, stateId, level, wave, heir, seed))];
						for (const s of there) expect(cutOff(room, stateId, heir, [s]), `${roomId}/${stateId} ${s.id} at danger ${level}`).toBe(false);
					}
			}
		}
	});

	it('says once a life what it would pass by', () => {
		const g = setup();
		g.knows();
		const relic = { id: 'r', roomId: ROWED_PAST[0]!, position: { x: 0, y: 0, z: 0 }, coins: 5, generation: 1, heirName: 'Ada' };
		g.kingdom.update((s) => void s.relics.push(relic));
		g.walkIn('willow-gate');
		g.player.position.set(-8, 0, 0);
		g.row(0.1);
		expect(g.log).toEqual([]);
		g.player.position.set(1.6, 0, -1);
		g.row(1);
		expect(g.log).toEqual(['boat.pouch']);
		// The next heir hears of the cape, when somebody there wears it and the pouch with it.
		g.kingdom.update((s) => {
			s.generation++;
			s.grudge = { name: 'Snag', kind: 'caster', roomId: ROWED_PAST[0]!, spawnId: 'x', heirName: 'Ada', generation: 1, relicId: 'r' };
		});
		g.row(1);
		expect(g.log).toEqual(['boat.pouch', 'boat.cape']);
	});
});

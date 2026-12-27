import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { createEnemiesSystem } from '../src/systems/enemies';
import { AMBUSH_WAVES, ROOMS, ambushWave, fitsAmbush } from '../src/systems/world/rooms';

/** Ambushers on the real enemies/ (#588): the doors are shut until they are beaten, so none may stand about unaware. */
describe('an ambush wave', () => {
	it('comes for the heir from anywhere in the room', () => {
		const room = ROOMS['mushroom-ring']!;
		const corner = { x: room.size.width / 2 - 2, z: room.size.depth / 2 - 2 };
		for (const kind of ['weak-rusher', 'rusher', 'caster'] as const) {
			const bus = new EventBus<GameEvents>();
			const entities = new Entities();
			entities.currentRoomId = room.id;
			entities.player = { position: new Vector3(corner.x, 0, corner.z), controllable: true } as unknown as PlayerHandle;
			const debug = new Debug();
			const enemies = createEnemiesSystem();
			enemies.init({ bus, entities, debug, kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
			let told = false;
			bus.on('enemy:telegraph', () => (told = true));
			bus.emit('enemy:reinforce', { roomId: room.id, spawns: [{ id: 'danger-wave-1-1', kind, x: -corner.x, z: corner.z }] });
			for (let t = 0; t < 14 && !told; t += 1 / 60) enemies.update!(1 / 60);
			expect(told, kind).toBe(true);
		}
	});

	it('leaps out of the hedge, harmless until it lands, and lands where it stands', () => {
		const bus = new EventBus<GameEvents>();
		const entities = new Entities();
		entities.currentRoomId = 'mushroom-ring';
		entities.player = { position: new Vector3(), controllable: true } as unknown as PlayerHandle;
		const scene = new Scene();
		const enemies = createEnemiesSystem();
		enemies.init({ bus, entities, debug: new Debug(), kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene, run: newRunState(), rng: new Rng(1), time: { inHitStop: false }, settings: { get: () => ({ colourSafe: false }) } } as unknown as GameContext);
		bus.emit('enemy:reinforce', { roomId: 'mushroom-ring', spawns: [{ id: 'danger-wave-1-1', kind: 'rusher', x: 0, z: -5, from: { x: 0, z: -8 } }] });
		const at = () => scene.children.at(-1)!.position;
		enemies.frame!(0, 1 / 60);
		expect(at().z).toBeCloseTo(-8);
		for (let t = 0; t < 0.35; t += 1 / 60) enemies.update!(1 / 60);
		enemies.frame!(0, 1 / 60);
		expect(at().y).toBeGreaterThan(0.3);
		expect(entities.damageables.get('mushroom-ring:danger-wave-1-1')!.position()).toMatchObject({ x: 0, z: -5 });
		for (let t = 0; t < 0.4; t += 1 / 60) enemies.update!(1 / 60);
		enemies.frame!(0, 1 / 60);
		expect(at().y).toBe(0);
	});

	it('arrives in sight: no further from the heir than the screen shows', () => {
		const room = ROOMS['mushroom-ring']!;
		AMBUSH_WAVES.forEach((waves, level) => waves.forEach((_, wave) => {
			for (const s of ambushWave(room, 'base', level, wave, { x: 0, z: 0 }, 3)) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(7);
		}));
	});

	it('never breaks out of a door, and only where the screen shows it when it can', () => {
		const room = ROOMS['mushroom-ring']!;
		for (let seed = 1; seed <= 20; seed++) {
			for (const s of ambushWave(room, 'base', 0, 0, { x: -2.5, z: -1.5 }, seed, (p) => p.z < -9)) expect(Math.hypot(s.from.x, s.from.z + 10)).toBeGreaterThanOrEqual(2.5);
			for (const s of ambushWave(room, 'base', 0, 0, { x: -2.5, z: -1.5 }, seed, (p) => p.x < -8)) expect(s.from.x).toBeLessThan(-8);
		}
	});

	it('comes from the other side of the heir the second time', () => {
		const room = ROOMS['mushroom-ring']!;
		const heir = { x: -2.5, z: -1.5 };
		for (let seed = 1; seed <= 20; seed++)
			// As the camera has it: the far hedge is on screen for a stretch of a few metres only.
			for (const sees of [() => true, (p: { x: number; z: number }) => p.z > -3 && p.z < -0.5])
				for (const s of ambushWave(room, 'base', 1, 1, heir, seed, sees, { x: -9.4, z: -1.5 })) expect(s.from.x).toBeGreaterThan(heir.x);
	});

	it('leaves the heir alone with it: whoever was here before stops attacking until it is over', () => {
		const bus = new EventBus<GameEvents>();
		const entities = new Entities();
		entities.currentRoomId = 'weir';
		entities.player = { position: new Vector3(0, 0, 3.5), controllable: true } as unknown as PlayerHandle;
		const enemies = createEnemiesSystem();
		enemies.init({ bus, entities, debug: new Debug(), kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
		bus.emit('room:entered', { roomId: 'weir', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 3.5 } });
		let shots = 0;
		bus.on('enemy:projectile', () => shots++);
		const run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) enemies.update!(1 / 60); };
		run(8);
		expect(shots).toBeGreaterThan(0);
		bus.emit('surprise:warned', { event: 'ambush', roomId: 'weir', seconds: 1.5 });
		run(1.5);
		bus.emit('doors:shut', { roomId: 'weir', shut: true });
		shots = 0;
		run(8);
		expect(shots).toBe(0);
		bus.emit('doors:shut', { roomId: 'weir', shut: false });
		run(8);
		expect(shots).toBeGreaterThan(0);
	});

	it('has its own rushers answer mashing (#645), but not one it holds back', () => {
		const heldBack = (shut: boolean, id: string) => {
			const bus = new EventBus<GameEvents>();
			const entities = new Entities();
			entities.currentRoomId = 'mushroom-ring';
			entities.player = { position: new Vector3(), controllable: true } as unknown as PlayerHandle;
			const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 1);
			kingdom.update((s) => void (s.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
			const enemies = createEnemiesSystem();
			enemies.init({ bus, entities, debug: new Debug(), kingdom, scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
			bus.emit('enemy:reinforce', { roomId: 'mushroom-ring', spawns: [{ id, kind: 'rusher', x: 1.5, z: 0 }] });
			for (let t = 0; t < 1; t += 1 / 60) enemies.update!(1 / 60);
			if (shut) bus.emit('doors:shut', { roomId: 'mushroom-ring', shut });
			bus.emit('player:attack', { origin: { x: 0, y: 1, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 1, pressGap: 0.1 });
			const foe = entities.damageables.get(`mushroom-ring:${id}`)!;
			return !foe.evades!({ attackerId: 'player', amount: 99, direction: { x: 1, y: 0, z: 0 }, knockback: 1, position: foe.position() });
		};
		expect(heldBack(true, 'ring-rusher-1')).toBe(true);
		expect(heldBack(false, 'ring-rusher-1')).toBe(false);
		expect(heldBack(true, 'danger-wave-1-1')).toBe(false);
	});

	/** Where some of a wave once stood across a gap from an heir and never came (#614). */
	const CUT_OFF = [
		['mossy-bridge', 'base', -8, 3.5],
		['sunken-path', 'base', 8.5, -3.5],
		['heron-island', 'base', 3.5, -5.5],
		['heron-island', 'overgrown', 3.5, -5.5],
		['heron-island', 'flooded', 3.5, -5.5],
		['weir', 'base', 0, 3.5],
		['weir', 'base', -7, 5.5],
		['weir', 'flooded', -9, 4.5],
	] as const;

	it.each(CUT_OFF)('comes right up to an heir who stands still: %s %s at %d, %d', (id, stateId, x, z) => {
		for (const level of [0, 3])
			for (const wave of [0, 1])
				for (const seed of [2, 5, 11]) {
					const bus = new EventBus<GameEvents>();
					const entities = new Entities();
					entities.currentRoomId = id;
					entities.player = { position: new Vector3(x, 0, z), controllable: true } as unknown as PlayerHandle;
					const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 1);
					kingdom.room(id).stateId = stateId;
					const enemies = createEnemiesSystem();
					enemies.init({ bus, entities, debug: new Debug(), kingdom, scene: new Scene(), run: newRunState(), rng: new Rng(1) } as unknown as GameContext);
					// The room's gaps and water come with this.
					bus.emit('room:entered', { roomId: id, stateId, fromRoomId: null, doorId: null, spawn: { x, y: 0, z } });
					const spawns = ambushWave(ROOMS[id]!, stateId, level, wave, { x, z }, seed) as GameEvents['enemy:reinforce']['spawns'];
					bus.emit('enemy:reinforce', { roomId: id, spawns });
					const nearest = new Map(spawns.filter((e) => e.kind.includes('rusher')).map((e) => [`${id}:${e.id}`, Infinity]));
					for (let t = 0; t < 14; t += 1 / 60) {
						enemies.update!(1 / 60);
						for (const [e, best] of nearest) {
							const at = entities.damageables.get(e)?.position();
							if (at) nearest.set(e, Math.min(best, Math.hypot(at.x - x, at.z - z)));
						}
					}
					for (const [e, best] of nearest) expect(best, `${e} level ${level} wave ${wave} seed ${seed}`).toBeLessThan(3.2);
				}
	});

	it('does not come at all to a strip too small for it to stand on', () => {
		expect(fitsAmbush(ROOMS.weir!, 'flooded', { x: 0, z: 3.5 })).toBe(false);
		for (const [id, stateId, x, z] of CUT_OFF) expect(fitsAmbush(ROOMS[id]!, stateId, { x, z }), `${id} ${stateId}`).toBe(true);
	});
});

import type { GameContext } from '@core/context';
import { EventBus } from '@core/bus';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { GameTime } from '@core/loop';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { SettingsStore } from '@core/settings';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createJuiceSystem } from '.';
import { MAX_SCUFFS_PER_ROOM } from './recipes';

interface JuiceState {
	trauma: number;
	debris: number;
	sparks: number;
	scuffs: number;
	hitStops: number;
	rumbles: number;
	sfx: Record<string, number>;
	shakeOffset: { x: number; y: number; z: number };
}

async function setup() {
	const storage = new MemoryStorage();
	const bus = new EventBus<GameEvents>();
	const time = new GameTime(60);
	const rumble = vi.fn();
	const physics = await createPhysics();
	const ctx = {
		scene: new Scene(),
		camera: new PerspectiveCamera(),
		renderer: null,
		physics,
		bus,
		kingdom: new KingdomStore(storage, bus, 'test', 1),
		run: newRunState(),
		input: { rumble },
		settings: new SettingsStore(storage, bus),
		time,
		entities: new Entities(),
		rng: new Rng(1),
		debug: new Debug(),
	} as unknown as GameContext;
	const juice = createJuiceSystem();
	juice.init(ctx);
	const state = () => ctx.debug.snapshot().juice as JuiceState;
	const enter = (roomId: string) => {
		ctx.entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	};
	const smash = (id: string, x = 1, kind = 'pot') =>
		bus.emit('breakable:smashed', { id, kind, roomId: 'village', position: { x, y: 0.4, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
	return { ctx, juice, bus, time, rumble, state, enter, smash };
}

describe('juice system', () => {
	let t: Awaited<ReturnType<typeof setup>>;
	beforeEach(async () => {
		t = await setup();
		t.enter('village');
	});

	it('stacks the full juice response on a smash', () => {
		t.smash('pot-1');
		const s = t.state();
		expect(t.time.inHitStop).toBe(true);
		expect(s.hitStops).toBe(1);
		expect(s.trauma).toBeGreaterThan(0);
		expect(s.debris).toBeGreaterThan(0);
		expect(s.sparks).toBeGreaterThan(0);
		expect(s.sfx.crunch).toBe(1);
		expect(t.rumble).toHaveBeenCalledOnce();
		expect(s.scuffs).toBe(1);
		expect(t.ctx.kingdom.room('village').scuffs[0]).toMatchObject({ x: 1, z: 0, kind: 'scuff', generation: 1 });
	});

	it('moves the camera shake offset in frame, and not at all with shake off', () => {
		t.smash('pot-1');
		t.juice.frame!(0, 1 / 60);
		const moved = t.state().shakeOffset;
		expect(Math.hypot(moved.x, moved.y, moved.z)).toBeGreaterThan(0);
		expect(t.ctx.camera.userData.shake).toEqual(moved);

		t.ctx.settings.set({ screenShake: 0 });
		t.smash('pot-2');
		t.juice.frame!(0, 1 / 60);
		const still = t.state().shakeOffset;
		expect(Math.hypot(still.x, still.y, still.z)).toBe(0);
	});

	it('honours the rumble setting', () => {
		t.ctx.settings.set({ rumble: false });
		t.smash('pot-1');
		t.bus.emit('fx:rumble', { strong: 1, weak: 1, durationMs: 100 });
		expect(t.rumble).not.toHaveBeenCalled();
	});

	it('plays a broken wall once even though combat and world both report it', () => {
		t.bus.emit('wall:broken', { id: 'wall-1', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		t.smash('wall-1', 0, 'cracked-wall');
		const s = t.state();
		expect(s.sfx.boom).toBe(1);
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(1);
		expect(t.ctx.kingdom.room('village').scuffs[0]!.kind).toBe('crack');
	});

	it('keeps scuffs bounded and redraws them on re-entry', () => {
		for (let i = 0; i < MAX_SCUFFS_PER_ROOM + 5; i++) {
			t.smash(`pot-${i}`, i * 0.1);
			t.time.tick += 60;
		}
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(MAX_SCUFFS_PER_ROOM);
		expect(t.state().scuffs).toBe(MAX_SCUFFS_PER_ROOM);

		t.enter('cellar');
		expect(t.state().scuffs).toBe(0);
		expect(t.state().debris).toBe(0);
		t.enter('village');
		expect(t.state().scuffs).toBe(MAX_SCUFFS_PER_ROOM);
	});

	it('debris bodies fall and expire', () => {
		t.smash('pot-1');
		const world = t.ctx.physics.world;
		expect(world.bodies.len()).toBeGreaterThan(0);
		for (let i = 0; i < 200; i++) t.juice.frame!(0, 1 / 60);
		expect(t.state().debris).toBe(0);
		expect(world.bodies.len()).toBe(0);
	});

	it('jingles and sparkles on loot', () => {
		t.bus.emit('loot:dropped', { dropId: 'd1', position: { x: 0, y: 0, z: 0 }, value: 1, sourceId: 'pot-1' });
		t.bus.emit('loot:picked', { dropId: 'd1', value: 1, pouch: 1, position: { x: 0, y: 0, z: 0 } });
		const s = t.state();
		expect(s.sfx.sparkle).toBe(1);
		expect(s.sfx.jingle).toBe(1);
		expect(s.sparks).toBeGreaterThan(0);
	});

	it('turns fx:impact requests into a recipe scaled by strength', () => {
		t.bus.emit('fx:impact', { position: { x: 0, y: 0, z: 0 }, strength: 2, kind: 'hit' });
		expect(t.state().sfx.thud).toBe(1);
		expect(t.time.inHitStop).toBe(true);
	});

	it('cleans up on dispose', () => {
		t.smash('pot-1');
		t.juice.dispose!();
		expect(t.ctx.scene.children).toHaveLength(0);
		expect(t.ctx.physics.world.bodies.len()).toBe(0);
	});
});

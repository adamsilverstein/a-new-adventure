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
import { RECIPES } from './recipes';

interface JuiceState {
	trauma: number;
	debris: number;
	sparks: number;
	scuffs: number;
	hitStops: number;
	impacts: number;
	rumbles: number;
	sfx: Record<string, number>;
	shakeOffset: { x: number; y: number; z: number };
	marks: string[];
	lastHitStop: number;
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
		expect(s.sfx['smash-pot']).toBe(1);
		expect(t.rumble).toHaveBeenCalledOnce();
		expect(s.scuffs).toBe(1);
		expect(t.ctx.kingdom.room('village').scuffs[0]).toMatchObject({ x: 1, z: 0, kind: 'scuff', generation: 1 });
	});

	it('tramples the ground where an enemy or an heir falls, and leaves burns to fire', () => {
		t.bus.emit('fx:impact', { position: { x: 2, y: 0, z: 1 }, strength: 1, kind: 'death' });
		t.bus.emit('player:died', { position: { x: 4, y: 0, z: 1 }, roomId: 'village', sourceId: 'x' });
		expect(t.ctx.kingdom.room('village').scuffs.map((s) => s.kind)).toEqual(['scuff', 'scuff']);
	});

	it('scorches the floor where an Ember bolt bursts, and not for a spell that does not burn', () => {
		const attack = (burns: boolean, x: number) =>
			t.bus.emit('spell:attack', { id: 'ember#1', spellId: 'ember', origin: { x, y: 0.5, z: 2 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 2, knockback: 6, burns });
		attack(false, 1);
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(0);
		attack(true, 3);
		expect(t.ctx.kingdom.room('village').scuffs).toEqual([expect.objectContaining({ x: 3, z: 2, kind: 'scorch', generation: 1 })]);
		expect(t.state().sfx.boom).toBe(1);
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
		// The real shapes and order: world's onDeath reports the bare prop id, then combat the damageable id.
		t.bus.emit('wall:broken', { id: 'wall-1', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		t.smash('village:wall-1', 0, 'cracked-wall');
		const s = t.state();
		expect(s.sfx.boom).toBe(1);
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(1);
		expect(t.ctx.kingdom.room('village').scuffs[0]!.kind).toBe('crack');
	});

	it('answers a breakable hit that does not break it, but not one that does', () => {
		const wall = { id: 'village:wall-1', health: 2 };
		t.ctx.entities.damageables.add(wall as never);
		const hit = () => t.bus.emit('combat:hit', { attackerId: 'player', targetId: wall.id, team: 'neutral', amount: 1, position: { x: 0, y: 0.85, z: 0 } });
		hit();
		expect(t.state().sfx.thud).toBe(1);
		expect(t.time.inHitStop).toBe(true);
		wall.health = 0;
		hit();
		expect(t.state().sfx.thud).toBe(1);
	});

	it('answers a shrugged-off hit with a dull thud and dust, not the clean hit', () => {
		const hit = (shrugged?: boolean) =>
			t.bus.emit('enemy:hit', { id: 'village:r', kind: 'rusher', amount: 1, remaining: 2, position: { x: 0, y: 0.6, z: 0 }, direction: { x: 1, y: 0, z: 0 }, ...(shrugged ? { shrugged } : {}) });
		hit(true);
		expect(t.state().sfx).toMatchObject({ thud: 1 });
		expect(t.state().sfx.hit ?? 0).toBe(0);
		hit();
		expect(t.state().sfx).toMatchObject({ thud: 1, hit: 1 });
	});

	const enemyHit = (over: object = {}) =>
		t.bus.emit('enemy:hit', { id: 'forest:r', kind: 'rusher', amount: 1, remaining: 2, position: { x: 0, y: 0.6, z: 0 }, direction: { x: 1, y: 0, z: 0 }, ...over });
	const enemyDies = (id = 'forest:r', kind = 'rusher') => t.bus.emit('enemy:died', { id, kind, roomId: 'village', position: { x: 0, y: 0.6, z: 0 } });

	it('marks a blow the family shield turns as shrugged off, not as one that hurt', () => {
		t.bus.emit('gift:blocked', { left: 1, position: { x: 0, y: 0.85, z: 0 }, direction: { x: -1, y: 0, z: 0 } });
		expect(t.state().marks).toEqual(['shrug']);
	});

	it('draws each kind of hit its own mark, a killing blow the kill\'s alone', () => {
		enemyHit();
		enemyHit({ amount: 2 });
		enemyHit({ shrugged: true });
		t.bus.emit('player:damaged', { amount: 1, hearts: 2, maxHearts: 3, sourceId: 'forest:r', position: { x: 0, y: 0.85, z: 0 } });
		expect(t.state().marks.sort()).toEqual(['heavy', 'hit', 'hurt', 'shrug']);
		enemyHit({ remaining: 0 });
		enemyDies();
		expect(t.state().marks.sort()).toEqual(['heavy', 'hit', 'hurt', 'kill', 'shrug']);
		for (let i = 0; i < 30; i++) t.juice.frame!(0, 1 / 60);
		while (t.time.inHitStop) t.time.consumeHitStop(1 / 60);
		for (let i = 0; i < 30; i++) t.juice.frame!(0, 1 / 60);
		expect(t.state().marks).toEqual([]);
	});

	it('pauses longer for a heavier blow', () => {
		const pause = (blow: () => void) => {
			t.time.tick++;
			blow();
			while (t.time.inHitStop) t.time.consumeHitStop(1 / 60);
			for (let i = 0; i < 60; i++) t.juice.frame!(0, 1 / 60);
			return t.state().lastHitStop;
		};
		const [shrug, hit, heavy, kill] = [() => enemyHit({ shrugged: true }), () => enemyHit(), () => enemyHit({ amount: 2 }), () => (enemyHit({ remaining: 0 }), enemyDies())].map(pause);
		expect(shrug!).toBeLessThan(hit!);
		expect(hit!).toBeLessThan(heavy!);
		expect(heavy!).toBeLessThan(kill!);
	});

	it('makes armour coming off the biggest blow of all, even after a flurry', () => {
		for (let i = 0; i < 6; i++) {
			t.time.tick++;
			enemyHit({ amount: 2 });
		}
		while (t.time.inHitStop) t.time.consumeHitStop(1 / 60);
		t.time.tick++;
		t.bus.emit('enemy:armour-broken', { id: 'forest:t', kind: 'tank', roomId: 'village', position: { x: 0, y: 0.6, z: 0 } });
		enemyHit({ id: 'forest:t', kind: 'tank', amount: 2 });
		expect(t.state().marks).toContain('break');
		expect(t.state().lastHitStop).toBeGreaterThan(RECIPES.enemyDied.hitStop);
		// The next hit on it is an ordinary one.
		t.time.tick++;
		enemyHit({ id: 'forest:t', kind: 'tank' });
		expect(t.state().marks.filter((m) => m === 'break')).toHaveLength(1);
	});

	it('shares one pause between blows in a step, and trims a flurry through a big group', () => {
		for (let i = 0; i < 9; i++) enemyHit({ id: `forest:r${i}` });
		expect(t.state().lastHitStop).toBe(3);
		while (t.time.inHitStop) t.time.consumeHitStop(1 / 60);

		// A kill on every sixth step for a second: at full length the pauses would double it.
		let stopped = 0;
		for (let i = 0; i < 60; i++) {
			t.time.tick++;
			if (i % 6 === 0) enemyDies(`forest:k${i}`);
			while (t.time.inHitStop) {
				t.time.consumeHitStop(1 / 60);
				t.juice.frame!(0, 1 / 60);
				stopped++;
			}
			t.juice.frame!(0, 1 / 60);
		}
		expect(stopped).toBeLessThan(60 * 0.75);
	});

	it('refills the pause budget for a test that steps by hand, whose frames pass no real time', () => {
		const page: Record<string, unknown> = {};
		t.ctx.debug.install(page, {});
		const game = page.__game as { do(name: string, ...args: unknown[]): void };
		const lastOf = (blows: number, eachStep: () => void) => {
			for (let i = 0; i < blows; i++) {
				t.time.tick++;
				enemyHit({ amount: 2 });
				for (let step = 0; step < 60; step++) {
					t.time.consumeHitStop(1 / 60);
					t.juice.frame!(0, 0);
					eachStep();
				}
			}
			return t.state().lastHitStop;
		};
		expect(lastOf(6, () => {})).toBe(1);
		expect(lastOf(6, () => game.do('refillPauses', 1))).toBe(RECIPES.enemyHitHeavy.hitStop);
	});

	it('kicks the view along the blow and holds it for the pause', () => {
		enemyHit();
		t.juice.frame!(0, 1 / 60);
		t.juice.frame!(0, 1 / 60);
		// The camera moves against the blow, so the picture moves with it.
		expect(t.state().shakeOffset.x).toBeLessThan(-0.05);
		while (t.time.inHitStop) t.time.consumeHitStop(1 / 60);
		for (let i = 0; i < 40; i++) t.juice.frame!(0, 1 / 60);
		expect(Math.abs(t.state().shakeOffset.x)).toBeLessThan(0.005);
	});

	it('makes nothing new in the scene while a big group is cut down', () => {
		const count = () => {
			let n = 0;
			t.ctx.scene.traverse(() => void n++);
			return n;
		};
		const before = count();
		const bodies = t.ctx.physics.world.bodies.len();
		for (let i = 0; i < 40; i++) {
			t.time.tick++;
			enemyHit({ id: `forest:r${i}`, remaining: 0 });
			enemyDies(`forest:r${i}`);
			t.bus.emit('fx:puff', { position: { x: 0, y: 0, z: 0 }, strength: 1 });
			t.juice.frame!(0, 1 / 60);
		}
		// One mesh of scuffs may join the first time a mark lands.
		expect(count() - before).toBeLessThanOrEqual(1);
		expect(t.ctx.physics.world.bodies.len()).toBe(bodies);
	});

	it('puffs dust without a sound, a shake or a pause', () => {
		t.bus.emit('fx:puff', { position: { x: 0, y: 0, z: 0 }, strength: 1 });
		const s = t.state();
		expect(s.sparks).toBeGreaterThan(0);
		expect([s.sfx, s.trauma, s.hitStops]).toEqual([{}, 0, 0]);
	});

	it('answers a killing blow on a steady enemy with the clean hit', () => {
		t.bus.emit('enemy:hit', { id: 'village:r', kind: 'rusher', amount: 1, remaining: 0, position: { x: 0, y: 0.6, z: 0 }, direction: { x: 1, y: 0, z: 0 }, shrugged: true });
		expect(t.state().sfx).toMatchObject({ hit: 1 });
		expect(t.state().sfx.thud ?? 0).toBe(0);
	});

	it('leaves a swarm hit to the critter\'s own flash or shake, shrugged off or not', () => {
		for (const shrugged of [undefined, true] as const)
			t.bus.emit('enemy:hit', { id: 'village:s.0', kind: 'swarm', amount: 1, remaining: 1, position: { x: 0, y: 0.75, z: 0 }, direction: { x: 1, y: 0, z: 0 }, ...(shrugged ? { shrugged } : {}) });
		expect(t.state().impacts).toBe(0);
		expect(t.state().trauma).toBe(0);
	});

	it('shares one debris budget across smashes in the same tick', () => {
		t.smash('pot-1');
		const one = t.state().debris;
		t.time.tick += 60;
		for (let i = 0; i < 5; i++) t.smash(`row-${i}`, i);
		expect(t.state().debris - one).toBeLessThan(one * 3);
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(6);
	});

	it('a dash through a swarm shares one light budget and leaves no scorch', () => {
		const die = (i: number) => t.bus.emit('enemy:died', { id: `village:s.${i}`, kind: 'swarm', roomId: 'village', position: { x: i * 0.3, y: 0.75, z: 0 } });
		const pos = { x: 0, y: 0.75, z: 0 };
		t.bus.emit('enemy:hit', { id: 'village:s.0', kind: 'swarm', amount: 1, remaining: 0, position: pos, direction: { x: 1, y: 0, z: 0 } });
		for (let i = 0; i < 7; i++) die(i);
		const s = t.state();
		expect(s.hitStops).toBe(7);
		expect(t.time.inHitStop).toBe(true);
		expect(s.trauma).toBeLessThan(0.5);
		expect(t.ctx.kingdom.room('village').scuffs).toHaveLength(0);
		expect(s.sfx.thud ?? 0).toBe(0);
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
		const awake = () => {
			let n = 0;
			world.bodies.forEach((b) => void (b.isEnabled() && n++));
			return n;
		};
		const made = world.bodies.len();
		expect(awake()).toBeGreaterThan(0);
		for (let i = 0; i < 200; i++) t.juice.frame!(0, 1 / 60);
		expect(t.state().debris).toBe(0);
		expect(awake()).toBe(0);
		// Made once and reused: a burst adds no body to the world.
		t.smash('pot-2');
		expect(world.bodies.len()).toBe(made);
	});

	it('jingles and sparkles on loot', () => {
		t.bus.emit('loot:dropped', { dropId: 'd1', position: { x: 0, y: 0, z: 0 }, value: 1, sourceId: 'pot-1' });
		t.bus.emit('loot:picked', { dropId: 'd1', value: 1, pouch: 1, position: { x: 0, y: 0, z: 0 } });
		const s = t.state();
		expect(s.sfx.sparkle).toBe(1);
		expect(s.sfx.jingle).toBe(1);
		expect(s.sparks).toBeGreaterThan(0);
	});

	it('asks audio/ for its sounds with fx:sound instead of playing them', () => {
		const heard: GameEvents['fx:sound'][] = [];
		t.bus.on('fx:sound', (e) => heard.push(e));
		t.smash('pot-1', 2);
		t.bus.emit('fx:impact', { position: { x: 0, y: 0, z: 0 }, strength: 2, kind: 'hit' });
		expect(heard).toEqual([
			{ cue: 'smash-pot', position: { x: 2, y: 0.4, z: 0 }, strength: 1 },
			{ cue: 'hit', position: { x: 0, y: 0, z: 0 }, strength: 2 },
		]);
	});

	it('picks the smash cue by material', () => {
		const heard: string[] = [];
		t.bus.on('fx:sound', (e) => heard.push(e.cue));
		['pot', 'crate', 'bramble', 'rotten-log', 'stone-urn'].forEach((kind, i) => t.smash(`p-${i}`, i, kind));
		expect(heard).toEqual(['smash-pot', 'smash-crate', 'smash-bramble', 'smash-log', 'smash-stone']);
	});

	it('turns fx:impact requests into a recipe scaled by strength', () => {
		t.bus.emit('fx:impact', { position: { x: 0, y: 0, z: 0 }, strength: 2, kind: 'hit' });
		expect(t.state().sfx.hit).toBe(1);
		expect(t.time.inHitStop).toBe(true);
	});

	it('cleans up on dispose', () => {
		t.smash('pot-1');
		t.juice.dispose!();
		expect(t.ctx.scene.children).toHaveLength(0);
		expect(t.ctx.physics.world.bodies.len()).toBe(0);
	});
});

import { airDimTo } from '@art/look/air';
import { describe, expect, it, vi } from 'vitest';
import { Box3, Scene, Vector3 } from 'three';
import { kit } from '@art/kit/index';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { barringKeeper, ROOMS as BUILT, type RoomDef } from '../world/rooms';
import { createGuardianSystem } from '.';
import { testDeck } from './fixtures';
import { GIFT_BEATS } from './gift';
import { barredSealLine, DECK_BAR, FORMS, KNEEL_GRACE, SEAL_ANSWER, SEAL_BARRED, SEAL_KEEPERS, sealCaption, TALK, TOLLS, TROLL } from './tuning';
import { t } from '@core/strings';

const glade: RoomDef = {
	id: 'glade',
	name: 'room.glade',
	area: 'forest',
	size: { width: 30, depth: 26 },
	spawn: { x: 0, z: 11 },
	doors: [],
	states: {
		base: { label: 'Glade', blocks: [], props: [], spawns: [{ id: 'old-stag', kind: 'guardian', x: 0, z: 0 }] },
		trampled: { label: 'Trampled', blocks: [{ kind: 'rubble', x: 2, z: 2, w: 1, d: 1 }], props: [], spawns: [{ id: 'old-stag', kind: 'guardian', x: 0, z: 0 }] },
	},
};
const sealRoom: RoomDef = {
	id: 'seal',
	name: 'room.seal',
	area: 'forest',
	size: { width: 16, depth: 16 },
	spawn: { x: 0, z: 6 },
	doors: [],
	states: { base: { label: 'Seal', blocks: [], props: [{ id: 'seal-stone', kind: 'seal-stone', x: 0, z: -2 }], spawns: [] } },
};
const village: RoomDef = { ...sealRoom, id: 'village', states: { base: { label: 'Village', blocks: [], props: [], spawns: [] } } };
const riverSeal: RoomDef = {
	...sealRoom,
	id: 'river-seal',
	states: {
		base: { label: 'River seal', blocks: [{ id: 'portcullis', kind: 'wall', x: 0, z: -7.55, w: 3.6, d: 0.4, h: 3.2 }], props: [{ id: 'river-seal', kind: 'seal-stone', x: 0, z: -2 }], spawns: [] },
	},
};
const ROOMS = { glade, seal: sealRoom, village, 'test-deck': testDeck, 'river-seal': riverSeal, 'ruined-bridge': BUILT['ruined-bridge']! };

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const events: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => events.push({ type, payload }));
	const position = new Vector3(0, 0, 11);
	entities.player = { position, facing: new Vector3(0, 0, -1), velocity: new Vector3(), dashing: false, controllable: true, teleport: (p: { x: number; z: number }) => void position.set(p.x, 0, p.z) } as unknown as PlayerHandle;
	const kingdom = new KingdomStore(storage, bus, 'k', 1);
	/** The held move, as core's Input reports it. */
	const move = { x: 0, y: 0 };
	/** Stand-in physics: counts the walls guardian/ has up, and its body's collider (#518) apart. */
	const bars = new Set<object>();
	const solids = new Set<{ at: { x: number; z: number } }>();
	type Desc = { solid: boolean; setTranslation: () => Desc; setCollisionGroups: () => Desc };
	const shape = (solid: boolean): Desc => {
		const d: Desc = { solid, setTranslation: () => d, setCollisionGroups: () => d };
		return d;
	};
	const physics = {
		rapier: { ColliderDesc: { cuboid: () => shape(false), cylinder: () => shape(true) } },
		world: {
			createCollider: (d: Desc) => {
				if (!d.solid) {
					const c = {};
					bars.add(c);
					return c;
				}
				const c = { at: { x: 0, z: 0 }, setTranslation: (p: { x: number; z: number }) => (c.at = { x: p.x, z: p.z }) };
				solids.add(c);
				return c;
			},
			removeCollider: (c: object) => bars.delete(c) || solids.delete(c as never),
		},
	};
	/** Game time, as core advances it each fixed step. */
	const time = { elapsed: 0 };
	const ctx = { bus, entities, kingdom, scene: new Scene(), run: newRunState(), debug: new Debug(), rng: new Rng(1), camera: { aspect: 16 / 9 }, input: { move: () => move }, options: { skipIntro: false }, physics, time } as unknown as GameContext;
	const system = createGuardianSystem(ROOMS);
	system.init(ctx);
	let current: string | null = null;
	/** `fromRoomId` null, as after a reload, unless given: only a heir who walks in is owed an entrance. */
	const enter = (roomId: string, spawn = { x: 0, y: 0, z: 0 }, fromRoomId: string | null = null) => {
		if (current) bus.emit('room:exited', { roomId: current });
		current = roomId;
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId, doorId: null, spawn });
	};
	const step = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds * 60); i++) {
			time.elapsed += 1 / 60;
			system.update!(1 / 60);
		}
	};
	const stag = () => entities.damageables.get('glade:old-stag');
	/** Land a hit the way combat/ does: lower health, onHit, then death at 0. */
	const hit = (amount: number, attackerId = 'player') => {
		const d = stag();
		if (!d) return false;
		d.health = Math.max(0, d.health - amount);
		d.onHit?.({ attackerId, amount, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() });
		if (d.health <= 0) d.onDeath?.({ attackerId, amount, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() });
		return true;
	};
	const nextGeneration = () => kingdom.update((s) => void (s.generation += 1));
	const names = () => events.map((e) => e.type);
	const state = () => (ctx.debug.snapshot().guardian as { state: string; form: string; disposition: string; x: number; z: number } | null);
	const debugSnapshot = () => ctx.debug.snapshot();
	return { move, bars, solids, bus, kingdom, enter, step, stag, hit, nextGeneration, names, events, state, storage, entities, debugSnapshot, scene: ctx.scene };
}

/** Beat it down to its kneel. */
function bringLow(s: ReturnType<typeof setup>): void {
	for (let i = 0; i < 600 && s.state()?.state !== 'kneel'; i++) {
		s.hit(2);
		// At half health it goes where no hit reaches it (#636).
		if ((s.state() as { hunt?: object | null }).hunt) s.step(0.1);
	}
	expect(s.state()?.state).toBe('kneel');
}

const showOf = (s: ReturnType<typeof setup>) => s.debugSnapshot().sealShow as { ms: number; rooms: string[] } | null;

describe('guardian system', () => {
	it('thins the waves by the bridge on a machine that had slowed down before it got there (#778)', async () => {
		const s = setup();
		const share = () => (s.debugSnapshot().surge as { share: number } | null)?.share;
		const quality = (level: number) => s.bus.emit('quality:changed', { level, pixelRatio: 1, shadows: true, frameMs: null });
		quality(3);
		s.enter('ruined-bridge');
		await vi.waitFor(() => expect(share()).toBeDefined(), 20_000);
		expect(share()).toBe(0.25);
		quality(1);
		expect(share()).toBe(0.75);
	}, 30_000);

	it('meets the heir in the glade, wary, and records the meeting', () => {
		const s = setup();
		s.enter('glade');
		expect(s.events.find((e) => e.type === 'guardian:encountered')?.payload).toEqual({ guardianId: 'old-stag', roomId: 'glade', disposition: 'wary', generation: 1 });
		expect(s.kingdom.get().guardians['old-stag']?.met).toEqual([1]);
		expect(s.stag()).toMatchObject({ kind: 'enemy', subkind: 'old-stag', maxHealth: FORMS['old-stag'].health });
	});

	it('kneels at 20% instead of dying, even to an overkill hit in an opening', () => {
		const s = setup();
		s.enter('glade');
		// Outside an opening its guard turns even a huge blow to a chip.
		s.hit(100);
		expect(s.state()?.state).not.toBe('kneel');
		expect(s.stag()!.health).toBeCloseTo(FORMS['old-stag'].health - FORMS['old-stag'].guard);
		// Its opening charge ends in a recovery (or a daze): the full blow lands then.
		const opening = () => {
			for (let i = 0; i < 1200 && !['recover', 'dazed', 'skid'].includes(s.state()?.state ?? ''); i++) s.step(1 / 60);
		};
		opening();
		s.hit(100);
		// At half health that blow sends it into the trees (#636); the next opening's is the last.
		expect(s.state()?.state).toBe('bound');
		expect(s.stag()!.health).toBe(FORMS['old-stag'].health / 2);
		opening();
		s.hit(100);
		expect(s.state()?.state).toBe('kneel');
		expect(s.names()).toContain('guardian:yielded');
		expect(s.names()).not.toContain('guardian:resolved');
		// Nothing can hurt it during the grace.
		expect(s.stag()).toBeUndefined();
		s.step(KNEEL_GRACE + 0.05);
		expect(s.stag()?.health).toBeGreaterThan(0);
	});

	describe('its charges out of the trees (#636)', () => {
		const hunt = () => {
			const s = setup();
			s.enter('glade');
			for (let i = 0; i < 100 && s.state()?.state !== 'bound'; i++) s.hit(1);
			s.step(1 / 60);
			return s;
		};
		const told = (s: ReturnType<typeof setup>) => s.events.filter((e) => e.type === 'guardian:hunting').map((e) => (e.payload as { on: boolean }).on);

		it('take the light away, and give it back by the last opening', () => {
			const s = hunt();
			expect([told(s), airDimTo()]).toEqual([[true], 1]);
			for (let i = 0; i < 1200 && (s.state() as { hunt?: { charge: number } | null }).hunt?.charge !== 2; i++) s.step(1 / 60);
			expect(told(s)).toEqual([true]);
			for (let i = 0; i < 300 && s.state()?.state !== 'skid'; i++) s.step(1 / 60);
			s.step(1 / 60);
			expect([told(s), airDimTo()]).toEqual([[true, false], 0]);
		});

		it('nothing lands on it in the trees, a late bolt either', () => {
			const s = hunt();
			const blow = { attackerId: 'ember#1', amount: 3, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: s.stag()!.position() };
			expect(s.stag()!.evades!(blow)).toBe(true);
			for (let i = 0; i < 600 && s.state()?.state !== 'skid'; i++) s.step(1 / 60);
			expect(s.stag()!.evades!(blow)).toBe(false);
		});

		it('end with the heir: the light is back over their fall', () => {
			const s = hunt();
			s.step(1);
			s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'glade', sourceId: 'glade:old-stag' });
			s.step(1 / 60);
			expect([told(s), airDimTo()]).toEqual([[true, false], 0]);
		});

		it('end when the heir leaves, and a new fight has its own', () => {
			const s = hunt();
			s.enter('village');
			expect([told(s), airDimTo()]).toEqual([[true, false], 0]);
			s.enter('glade');
			// As the heir left it, and its trees are still to come (#748).
			expect(s.stag()!.health).toBe(18);
			for (let i = 0; i < 100 && s.state()?.state !== 'bound'; i++) s.hit(1);
			s.step(1 / 60);
			expect(told(s)).toEqual([true, false, true]);
		});

		it('leave the choice as it was: it kneels and can be spared', () => {
			const s = hunt();
			bringLow(s);
			s.step(1 / 60);
			expect(told(s)).toEqual([true, false]);
			s.enter('village');
			expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ outcome: 'spared' });
		});
	});

	it('walking away spares it; the next heir finds it friendly and passes to the seal', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('village');
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ outcome: 'spared', generation: 1 });
		expect(s.kingdom.get().guardians['old-stag']).toMatchObject({ spared: 1, slain: 0, disposition: 'friendly', fought: 1 });

		s.nextGeneration();
		s.enter('glade');
		expect(s.state()).toMatchObject({ form: 'old-stag', disposition: 'friendly', state: 'friendly' });
		expect(s.stag()).toBeUndefined();
		expect(s.names().filter((n) => n === 'enemy:spawned')).toHaveLength(1);
		const attacks = () => s.names().filter((n) => n === 'enemy:attack').length;
		const before = attacks();
		s.step(3);
		expect(attacks()).toBe(before);
		s.enter('seal');
		const resolved = s.events.filter((e) => e.type === 'guardian:resolved').map((e) => e.payload);
		expect(resolved.at(-1)).toMatchObject({ outcome: 'passed', generation: 2 });
	});

	it('one more strike after the grace slays it; the next heir meets the fawn, hostile', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		// A strike inside the grace can't land (it is not hittable); a spell after it is absorbed.
		s.step(KNEEL_GRACE + 0.05);
		s.hit(1, 'ember#1');
		expect(s.state()?.state).toBe('kneel');
		s.hit(1);
		expect(s.state()?.state).toBe('fallen');
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ outcome: 'slain' });
		expect(s.kingdom.get().guardians['old-stag']).toMatchObject({ slain: 1, disposition: 'hostile', lastOutcome: 'slain' });

		// The same heir coming back finds the glade empty.
		s.enter('village');
		s.enter('glade');
		expect(s.state()).toBeNull();

		s.nextGeneration();
		s.enter('glade');
		expect(s.state()).toMatchObject({ form: 'fawn', disposition: 'hostile' });
		expect(s.stag()?.subkind).toBe('fawn');
	});

	it('its body is solid to the heir while it stands or kneels, follows it, and goes when it falls or the room does (#518)', () => {
		const s = setup();
		s.enter('glade');
		expect(s.solids.size).toBe(1);
		s.step(2);
		const [solid] = [...s.solids];
		expect(solid!.at).toMatchObject({ x: s.state()!.x, z: s.state()!.z });
		bringLow(s);
		expect(s.solids.size).toBe(1);
		s.step(KNEEL_GRACE + 0.05);
		s.hit(1);
		expect(s.state()?.state).toBe('fallen');
		expect(s.solids.size).toBe(0);
		s.nextGeneration();
		s.enter('glade');
		expect(s.solids.size).toBe(1);
		s.enter('village');
		expect(s.solids.size).toBe(0);
	});

	it('a slain stag never locks the forest seal: its fawn keeps the glade and can be resolved', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.step(KNEEL_GRACE + 0.05);
		s.hit(1);
		s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'glade', sourceId: 'debug' });
		s.nextGeneration();
		s.bus.emit('run:started', { generation: 2, heirName: 'Brenna' } as never);
		s.enter('seal');
		const seal = s.entities.interactables.get('seal:seal-stone')!;
		// The fawn still stands between the heir and the seal.
		expect(seal.enabled()).toBe(false);
		s.enter('glade');
		expect(s.state()?.form).toBe('fawn');
		bringLow(s);
		s.enter('seal');
		expect(s.entities.interactables.get('seal:seal-stone')!.enabled()).toBe(true);
	});

	it.each([
		{ form: 'stag', room: 'glade', id: 'glade:old-stag', view: 'guardian:old-stag' },
		{ form: 'troll', room: 'test-deck', id: 'test-deck:troll', view: 'guardian:troll' },
	])('a slain $form lies in its own room and never follows the heir into the next (#635)', ({ room, id, view }) => {
		const s = setup();
		s.enter(room);
		const strike = (amount: number) => {
			const d = s.entities.damageables.get(id);
			if (!d) return;
			const blow = { attackerId: 'player', amount, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() };
			d.health = Math.max(0, d.health - amount);
			d.onHit?.(blow);
			if (d.health <= 0) d.onDeath?.(blow);
		};
		for (let i = 0; i < 9000 && s.state()?.state !== 'kneel'; i++) {
			strike(2);
			s.step(1 / 60);
		}
		s.step(KNEEL_GRACE + 0.1);
		strike(1);
		expect(s.state()?.state).toBe('fallen');
		expect(s.scene.getObjectByName(view) !== undefined).toBe(true);
		s.enter('village');
		expect(s.scene.getObjectByName(view) !== undefined).toBe(false);
	});

	describe('its entrance (#635)', () => {
		const SPAWN = { x: 0, y: 0, z: 11 };
		const walkIn = (s: ReturnType<typeof setup>, room = 'glade') => s.enter(room, SPAWN, 'village');
		const shots = (s: ReturnType<typeof setup>) => s.events.filter((e) => e.type === 'cinematic:request').length;
		const onStage = (s: ReturnType<typeof setup>) => s.scene.getObjectByName('guardian:entrance') !== undefined;

		it('asks for one shot and holds the fight until the camera is back', () => {
			const s = setup();
			walkIn(s);
			expect(shots(s)).toBe(1);
			expect(onStage(s)).toBe(true);
			s.step(3);
			expect(s.state()?.state).toBe('waiting');
			expect(s.names()).not.toContain('enemy:telegraph');
			s.bus.emit('cinematic:ended', { id: 'guardian-entrance' });
			expect(onStage(s)).toBe(false);
			s.step(3);
			expect(s.names()).toContain('enemy:telegraph');
		});

		it('starts the fight even if no camera ever ends the shot', () => {
			const s = setup();
			walkIn(s);
			s.step(8);
			expect(onStage(s)).toBe(false);
			expect(s.names()).toContain('enemy:telegraph');
		});

		it('is not played twice to one heir, nor to one a reload puts back in the room', () => {
			const s = setup();
			walkIn(s);
			s.enter('village');
			expect(onStage(s)).toBe(false);
			walkIn(s);
			expect(shots(s)).toBe(1);
			const again = setup();
			again.enter('glade');
			expect(shots(again)).toBe(0);
		});

		it('a friendly guardian needs none', () => {
			const s = setup();
			walkIn(s);
			s.bus.emit('cinematic:ended', { id: 'guardian-entrance' });
			bringLow(s);
			s.enter('village');
			s.nextGeneration();
			walkIn(s);
			expect(s.state()?.state).toBe('friendly');
			expect(shots(s)).toBe(1);
		});
	});

	it('dying beside a kneeling guardian does not spare it', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'glade', sourceId: 'debug' });
		s.enter('village');
		expect(s.names()).not.toContain('guardian:resolved');
		expect(s.kingdom.get().guardians['old-stag']?.disposition).toBe('wary');
	});

	it('the seal breaks only after this generation resolves its guardian, and the break is saved', () => {
		const storage = new MemoryStorage();
		const s = setup(storage);
		s.enter('seal');
		const seal = () => s.entities.interactables.get('seal:seal-stone')!;
		expect(seal().enabled()).toBe(false);
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		expect(seal().enabled()).toBe(true);
		seal().interact();
		expect(s.events.find((e) => e.type === 'seal:broken')?.payload).toMatchObject({ sealId: 'seal-stone', roomId: 'seal', generation: 1, heirName: 'Aldric', outcome: 'spared' });
		expect(seal().enabled()).toBe(false);

		// The break pushes the camera in on the seal, skippable after 2 s.
		const request = s.events.find((e) => e.type === 'cinematic:request')?.payload;
		expect(request).toMatchObject({ id: 'seal-break:kneel', focus: { x: 0, z: -2 }, skipAfterMs: 2000 });
		expect(s.names().indexOf('seal:broken')).toBeLessThan(s.names().indexOf('cinematic:request'));

		const reloaded = new KingdomStore(storage, new EventBus<GameEvents>(), 'k', 1);
		expect(reloaded.get().seals['seal-stone']).toEqual({ broken: true, generation: 1, heirName: 'Aldric', outcome: 'spared' });
		expect(reloaded.get().guardians['old-stag']?.disposition).toBe('friendly');
	});

	it('backs an heir off the stone\'s base as the seal breaks, and leaves one already clear where they are', () => {
		const stone = new Box3().setFromObject(kit.sealStone({ seed: 1 }).group);
		const base = Math.max(-stone.min.x, stone.max.x, -stone.min.z, stone.max.z);
		for (const [x, z] of [[0, -1.25], [0.9, -1.8], [-0.7, -1.3], [0, -0.1]] as const) {
			const s = setup();
			s.enter('glade');
			bringLow(s);
			s.enter('seal');
			const heir = s.entities.player!.position;
			s.entities.player!.teleport({ x, y: 0, z });
			const before = Math.hypot(x, z + 2);
			s.entities.interactables.get('seal:seal-stone')!.interact();
			// Clear before the first crack, by a kneeling heir's reach.
			s.step(0.7);
			const after = Math.hypot(heir.x, heir.z + 2);
			expect(after, `from ${x},${z}`).toBeGreaterThan(base + 0.25);
			if (before > base + 0.4) expect(after).toBeCloseTo(before, 5);
			// Straight back from the stone, not round it.
			expect(Math.atan2(heir.x, heir.z + 2)).toBeCloseTo(Math.atan2(x, z + 2), 5);
		}
	});

	it('stages the seal break and names the rooms the family changed, and clears on cinematic:ended', () => {
		const s = setup();
		s.kingdom.update((k) => {
			k.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'glade', coinsBanked: 0, coinsLost: 0, changes: [{ roomId: 'glade', from: 'base', to: 'trampled', reason: 'fought' }] });
		});
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		s.entities.interactables.get('seal:seal-stone')!.interact();
		expect(showOf(s)).toMatchObject({ ms: 0, rooms: ['glade'] });
		s.step(1.6);
		const cues = s.events.filter((e) => e.type === 'fx:sound').map((e) => (e.payload as { cue: string }).cue);
		expect(cues).toEqual(expect.arrayContaining(['seal-crack', 'seal-break']));
		// A skip (or the camera finishing) ends the shot; the stage clears.
		s.bus.emit('cinematic:ended', { id: 'seal-break:kneel' });
		expect(showOf(s)).toBeNull();
	});

	it('after the seal break, a caption says where to go next; leaving mid-show does not', () => {
		const s = setup();
		const afterSeal = () => s.events.filter((e) => e.type === 'bark:show' && (e.payload as { id: string }).id === 'seal-after');
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		s.entities.interactables.get('seal:seal-stone')!.interact();
		s.step(1);
		expect(afterSeal()).toHaveLength(0);
		s.bus.emit('cinematic:ended', { id: 'seal-break:kneel' });
		expect(afterSeal()).toHaveLength(1);
		expect(afterSeal()[0]!.payload).toMatchObject({ text: 'The seal is broken. The west door stands open to the river. The lit waystone leads home.', speaker: null, position: null, channel: 'bark' });

		// A walk out of the room mid-show clears the stage without the caption.
		const t = setup();
		t.enter('glade');
		bringLow(t);
		t.enter('seal');
		t.entities.interactables.get('seal:seal-stone')!.interact();
		t.enter('village');
		expect(t.events.some((e) => e.type === 'bark:show')).toBe(false);
	});

	it('clears the stage on time even with no camera to end the shot', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		s.entities.interactables.get('seal:seal-stone')!.interact();
		s.step(10);
		expect(showOf(s)).toBeNull();
	});
});

describe('the caption after a seal breaks', () => {
	it('names the river door and the waystone for the forest seal, once the river is open', () => {
		expect(sealCaption('seal-stone', true)).toBe('seal.after.forest');
		expect(sealCaption('seal-stone', false)).toBe('seal.after');
		expect(sealCaption('river-seal', false)).toBe('seal.after.river');
		expect(sealCaption('other', true)).toBe('seal.after');
	});
});

describe('a seal its keeper still bars (#436)', () => {
	const barred = (s: ReturnType<typeof setup>, sealId: string) => s.entities.interactables.get(`seal:${sealId}:barred`)!;
	const lines = (s: ReturnType<typeof setup>) => s.events.filter((e) => e.type === 'bark:show').map((e) => e.payload as { id: string; text: string; speaker: string | null; position: { x: number; z: number } | null });
	const knocks = (s: ReturnType<typeof setup>) => s.events.filter((e) => e.type === 'fx:sound' && (e.payload as { cue: string }).cue === 'blocked').length;

	it('has lines for every keeper, and a plain one for a keeper without', () => {
		for (const keeper of Object.values(SEAL_KEEPERS)) {
			const own = SEAL_BARRED[keeper]!;
			expect(barredSealLine(keeper, false)).toBe(own.wary);
			expect(barredSealLine(keeper, true)).toBe(own.friendly);
			// Registered, not a bare key.
			for (const key of [own.wary, own.friendly]) expect(t(key)).not.toBe(key);
		}
		expect(barredSealLine('nobody', false)).toBe('seal.barred');
		expect(barredSealLine(undefined, true)).toBe('seal.barred');
	});

	it('answers a heir who ran past the troll: a prompt at the stone, a line that names the troll, and a knock', () => {
		const s = setup();
		s.enter('test-deck');
		s.enter('river-seal');
		expect(s.entities.interactables.get('seal:river-seal')!.enabled()).toBe(false);
		const stone = barred(s, 'river-seal');
		expect(stone.enabled()).toBe(true);
		expect(t(stone.prompt)).toBe('Try the seal');
		expect(s.debugSnapshot().seal).toMatchObject({ ready: false, broken: false });
		stone.interact();
		expect(lines(s)).toEqual([{ id: 'seal-barred', text: t('seal.barred.troll'), speaker: null, position: { x: 0, y: 2.4, z: -2 }, durationMs: SEAL_ANSWER.durationMs, channel: 'bark' }]);
		expect(t('seal.barred.troll')).toContain('troll');
		expect(knocks(s)).toBe(1);
		expect(s.kingdom.get().seals['river-seal']).toBeUndefined();
	});

	it('says the line once however often the key is mashed, and again after the repeat', () => {
		const s = setup();
		s.enter('test-deck');
		s.enter('river-seal');
		const stone = barred(s, 'river-seal');
		for (let i = 0; i < 20; i++) {
			stone.interact();
			s.step(0.1);
		}
		expect(lines(s)).toHaveLength(1);
		expect(knocks(s)).toBe(1);
		s.step(SEAL_ANSWER.repeat - 2 + 0.1);
		stone.interact();
		expect(lines(s)).toHaveLength(2);
		// A new visit answers at once.
		s.enter('village');
		s.enter('river-seal');
		barred(s, 'river-seal').interact();
		expect(lines(s)).toHaveLength(3);
	});

	it('keeps the line up no longer than the wait before it can repeat', () => {
		expect(SEAL_ANSWER.durationMs).toBeLessThanOrEqual(SEAL_ANSWER.repeat * 1000);
	});

	it('the forest seal answers for its keeper in the glade, stag or fawn', () => {
		const s = setup();
		s.enter('glade');
		s.enter('seal');
		barred(s, 'seal-stone').interact();
		expect(lines(s).at(-1)?.text).toBe(t('seal.barred.old-stag'));
		// Slain: its fawn keeps the glade, hostile, and the next heir is told the same.
		s.enter('glade');
		bringLow(s);
		s.step(KNEEL_GRACE + 0.1);
		s.hit(1);
		s.nextGeneration();
		s.enter('village');
		s.enter('seal');
		barred(s, 'seal-stone').interact();
		expect(lines(s).at(-1)?.text).toBe(t('seal.barred.old-stag'));
	});

	it('a friendly keeper not yet passed is named as one who will let the heir by', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('village');
		s.nextGeneration();
		s.enter('seal');
		barred(s, 'seal-stone').interact();
		expect(lines(s).at(-1)?.text).toBe(t('seal.barred.old-stag.friendly'));
		// Walking past it opens the seal: the barred prompt goes and the break prompt comes.
		s.enter('glade');
		s.enter('seal');
		expect(barred(s, 'seal-stone').enabled()).toBe(false);
		expect(s.entities.interactables.get('seal:seal-stone')!.enabled()).toBe(true);
		const before = lines(s).length;
		barred(s, 'seal-stone').interact();
		expect(lines(s)).toHaveLength(before);
	});

	it('a broken seal has neither prompt, and both go with the room', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		s.entities.interactables.get('seal:seal-stone')!.interact();
		expect(barred(s, 'seal-stone').enabled()).toBe(false);
		expect(s.entities.interactables.get('seal:seal-stone')!.enabled()).toBe(false);
		s.enter('village');
		expect(s.entities.interactables.get('seal:seal-stone:barred')).toBeUndefined();
		expect(s.entities.interactables.get('seal:seal-stone')).toBeUndefined();
	});
});

describe('guardian system, the Old Stag\'s wounds (#748)', () => {
	const toHalf = (s: ReturnType<typeof setup>) => {
		for (let i = 0; i < 600 && !(s.state() as { hunt?: object | null }).hunt; i++) {
			s.hit(2);
			s.step(1 / 60);
		}
	};

	it('keeps them for the same heir, and still has its hunt to come if they walked out of it', () => {
		const s = setup();
		s.enter('glade');
		toHalf(s);
		s.enter('village');
		s.enter('glade');
		expect(s.stag()?.health).toBe(15);
		expect((s.state() as { hunt?: object | null }).hunt).toBeNull();
		s.step(2);
		s.hit(1);
		expect((s.state() as { hunt?: object | null }).hunt).not.toBeNull();
	});

	it('hunts no second time once its hunt is over', () => {
		const s = setup();
		s.enter('glade');
		toHalf(s);
		for (let i = 0; i < 3000 && (s.state() as { hunt?: object | null }).hunt; i++) s.step(1 / 60);
		s.enter('village');
		s.enter('glade');
		expect(s.stag()?.health).toBe(15);
		s.hit(1);
		expect(s.stag()!.health).toBeLessThan(15);
		expect((s.state() as { hunt?: object | null }).hunt).toBeNull();
	});
});

describe('guardian system, the bridge troll', () => {
	const deck = testDeck.states.base.spawns[0]!.arena!;
	const troll = (s: ReturnType<typeof setup>) => s.entities.damageables.get('test-deck:troll');
	const cues = (s: ReturnType<typeof setup>) => s.events.filter((e) => e.type === 'fx:sound').map((e) => (e.payload as { cue: string }).cue);
	/** Hit the troll the way combat/ does. */
	const strike = (s: ReturnType<typeof setup>, amount: number, attackerId = 'player') => {
		const d = troll(s);
		if (!d) return;
		d.health = Math.max(0, d.health - amount);
		d.onHit?.({ attackerId, amount, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() });
		if (d.health <= 0) d.onDeath?.({ attackerId, amount, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() });
	};
	const onDeck = (s: ReturnType<typeof setup>, z = 4) => s.entities.player!.position.set(0, 0, z);
	const offDeck = (s: ReturnType<typeof setup>) => s.entities.player!.position.set(0, 0, deck.z + deck.d / 2 + 1);
	/** Wait for the club to stick (or a throw's recovery), then land one big blow, until it sits. */
	const bringTrollLow = (s: ReturnType<typeof setup>) => {
		for (let i = 0; i < 6000 && s.state()?.state !== 'kneel'; i++) {
			if (['stuck', 'lob-recover'].includes(s.state()?.state ?? '')) strike(s, 100);
			else s.step(1 / 60);
		}
		expect(s.state()?.state).toBe('kneel');
	};
	const toll = (s: ReturnType<typeof setup>) => (s.debugSnapshot().toll as { open: boolean } | null)?.open;
	const enterDeck = (s: ReturnType<typeof setup>) => {
		offDeck(s);
		s.enter('test-deck');
	};

	it('keeps his wounds while the same heir steps out and back, and meets the next one whole (#748)', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		for (let i = 0; i < 6000 && s.state()?.state !== 'stuck' && s.state()?.state !== 'lob-recover'; i++) s.step(1 / 60);
		strike(s, 10);
		expect(troll(s)?.health).toBe(TROLL.health - 10);
		offDeck(s);
		s.enter('village');
		s.enter('test-deck');
		expect(troll(s)).toMatchObject({ health: TROLL.health - 10, maxHealth: TROLL.health });
		expect(s.state()?.state).toBe('guard');
		// A blow at the door is turned like any other.
		strike(s, 10);
		expect(troll(s)?.health).toBe(TROLL.health - 10 - TROLL.guard);
		s.bus.emit('player:died', {} as never);
		s.nextGeneration();
		s.bus.emit('run:started', {} as never);
		s.enter('village');
		s.enter('test-deck');
		expect(troll(s)?.health).toBe(TROLL.health);
	});

	it('stepping in and out for a chip at the door wins nothing quickly (#748)', () => {
		const s = setup();
		enterDeck(s);
		let trips = 0;
		for (; trips < 1000 && s.state()?.state !== 'kneel'; trips++) {
			strike(s, 100);
			if (s.state()?.state === 'kneel') break;
			s.enter('village');
			s.enter('test-deck');
		}
		expect(trips).toBeGreaterThan(120);
	});

	it('tells whether a blow landed in an opening or was turned, and nothing of one that glances off (#748)', () => {
		const s = setup();
		enterDeck(s);
		const struck = () => s.events.filter((e) => e.type === 'guardian:struck').map((e) => (e.payload as { open: boolean }).open);
		strike(s, 3);
		strike(s, 3);
		expect(struck()).toEqual([false]);
		onDeck(s);
		for (let i = 0; i < 6000 && s.state()?.state !== 'stuck' && s.state()?.state !== 'lob-recover'; i++) s.step(1 / 60);
		strike(s, 3);
		expect(struck()).toEqual([false, true]);
	});

	it('meets the heir as Old Tollan with 40 health, and guards the deck until the heir steps on', () => {
		const s = setup();
		enterDeck(s);
		expect(troll(s)).toMatchObject({ subkind: 'troll', maxHealth: TROLL.health });
		expect(s.events.find((e) => e.type === 'enemy:spawned')?.payload).toMatchObject({ kind: 'troll' });
		s.step(5);
		expect(s.state()?.state).toBe('guard');
		expect(s.names()).not.toContain('enemy:telegraph');
		onDeck(s);
		s.step(TROLL.intro + 0.1);
		expect(s.state()?.state).not.toBe('guard');
	});

	describe('a heir carried in by a held move (#334)', () => {
		const bank = { x: 0, y: 0, z: deck.z + deck.d / 2 + 0.5 };
		const carriedIn = () => {
			const s = setup();
			offDeck(s);
			s.move.y = -1;
			s.enter('test-deck', bank);
			return s;
		};

		it('bars the deck, and the step the door carried starts nothing', () => {
			const s = carriedIn();
			expect(s.bars.size).toBe(4);
			// Even on the deck, should the walls fail: the heir never chose this step.
			onDeck(s, 10);
			s.step(TROLL.intro + 1);
			expect(s.state()?.state).toBe('guard');
			expect(toll(s)).toBe(true);
		});

		it('lifts the bar once the move is let go, and a step on purpose starts the fight', () => {
			const s = carriedIn();
			s.step(0.2);
			s.move.y = 0;
			// The bars outlast the heir's run, which carries on a moment after the key is up.
			s.step(DECK_BAR.linger - 0.05);
			expect(s.bars.size).toBe(4);
			s.step(0.1);
			expect(s.bars.size).toBe(0);
			expect(s.state()?.state).toBe('guard');
			s.move.y = -1;
			onDeck(s, 10);
			s.step(TROLL.intro + 0.1);
			expect(s.state()?.state).not.toBe('guard');
		});

		it('lifts the bar when the heir turns back, and keeps it for a sidestep', () => {
			const s = carriedIn();
			s.move.x = 1;
			s.step(1 / 60);
			expect(s.bars.size).toBe(4);
			s.move.x = 0;
			s.move.y = 1;
			s.step(DECK_BAR.linger + 0.05);
			expect(s.bars.size).toBe(0);
		});

		it('a swing still starts the fight, and lifts the bar', () => {
			const s = carriedIn();
			strike(s, 1);
			s.step(1 / 60);
			expect(s.state()?.state).not.toBe('guard');
			expect(s.bars.size).toBe(0);
		});

		it('never bars the deck for a heir who arrives at its far end, out of talk reach (#436)', () => {
			const s = setup();
			// The north bank, with the move south held: the troll guards 19.5 m away at the south end.
			const north = { x: 0, y: 0, z: deck.z - deck.d / 2 - 0.5 };
			s.entities.player!.position.set(north.x, 0, north.z);
			s.move.y = 1;
			s.enter('test-deck', north);
			expect(s.bars.size).toBe(0);
			expect((s.debugSnapshot().guardian as { held: boolean }).held).toBe(false);
			expect(s.state()?.state).toBe('guard');
			// So the step on to the deck is the heir's own, and counts.
			onDeck(s, -10);
			s.step(TROLL.intro + 0.1);
			expect(s.state()?.state).not.toBe('guard');
		});

		it('holds at the edge of its reach and not a step past it', () => {
			const at = (d: number) => {
				const s = setup();
				// West of the troll, off the deck's side, `d` from its centre.
				const spawn = { x: -d, y: 0, z: 8 };
				s.entities.player!.position.set(spawn.x, 0, spawn.z);
				s.move.x = 1;
				s.enter('test-deck', spawn);
				return s.bars.size;
			};
			expect(DECK_BAR.reach).toBeGreaterThanOrEqual(TALK.radius);
			expect(at(DECK_BAR.reach - 0.1)).toBe(4);
			expect(at(DECK_BAR.reach + 0.1)).toBe(0);
		});

		it('leaves no bar behind on the way out, and sets none for a heir who walked in with no move held', () => {
			const s = carriedIn();
			s.enter('glade');
			expect(s.bars.size).toBe(0);
			s.move.y = 0;
			offDeck(s);
			s.enter('test-deck', bank);
			expect(s.bars.size).toBe(0);
			onDeck(s, 10);
			s.step(TROLL.intro + 0.1);
			expect(s.state()?.state).not.toBe('guard');
		});
	});

	it('sends its cues through fx:sound with the brief\'s ids', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s, 8 - TROLL.holdDistance);
		s.step(6);
		// The heir stands at club length and never moves, so the slam lands there.
		expect(cues(s)).toEqual(expect.arrayContaining(['troll-heave', 'troll-slam']));
		// Crowd it: a sweep. A far heir draws a boulder.
		onDeck(s, 6);
		s.step(8);
		expect(cues(s)).toContain('troll-snort');
		onDeck(s, -8);
		s.step(8);
		expect(cues(s)).toContain('troll-grunt');
		bringTrollLow(s);
		expect(cues(s)).toContain('troll-sit');
		s.step(KNEEL_GRACE + 0.05);
		strike(s, 1);
		expect(cues(s)).toContain('troll-fall');
		expect(cues(s).every((c) => !c.startsWith('guardian-'))).toBe(true);
	});

	it('a missed slam sticks the club with a troll-stuck cue', () => {
		const s = setup();
		enterDeck(s);
		// Hug it, so the club lands past the heir.
		onDeck(s, 6);
		for (let i = 0; i < 3000 && !cues(s).includes('troll-stuck'); i++) {
			const g = s.state() as unknown as { x: number; z: number };
			s.entities.player!.position.set(g.x, 0, g.z - 2.4);
			s.step(1 / 60);
		}
		expect(cues(s)).toContain('troll-stuck');
	});

	it('a slam on a weak plank asks world/ to break it, and a broken plank stops the troll', () => {
		const s = setup();
		enterDeck(s);
		// Stand so the club lands on plank-1 (z 1): club length north of the troll.
		const breaks = () => s.events.filter((e) => e.type === 'block:break').map((e) => e.payload);
		for (let i = 0; i < 3000 && breaks().length === 0; i++) {
			const g = s.state() as unknown as { x: number; z: number };
			s.entities.player!.position.set(0, 0, g.z - TROLL.slam.reach < 1 ? 1 : Math.min(4, g.z - TROLL.slam.reach));
			s.step(1 / 60);
		}
		expect(breaks()[0]).toEqual({ roomId: 'test-deck', blockId: 'plank-1', cause: 'troll-slam' });
		expect(cues(s)).toContain('plank-break');
		s.bus.emit('block:broken', { roomId: 'test-deck', blockId: 'plank-1', position: { x: 0, y: 0, z: 1 } });
		// The heir across the gap: the troll won't follow into it.
		onDeck(s, -4);
		s.step(6);
		expect((s.state() as unknown as { z: number }).z).toBeGreaterThan(1);
	});

	it('spells and deflected bolts never slay it; one deliberate swing after the grace does', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		expect(s.names()).toContain('guardian:yielded');
		s.step(KNEEL_GRACE + 0.05);
		strike(s, 50, 'ember#3');
		strike(s, 50, 'deflect:bolt-7');
		expect(s.state()?.state).toBe('kneel');
		expect(troll(s)?.health).toBeGreaterThan(0);
		strike(s, 1);
		expect(s.state()?.state).toBe('fallen');
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ guardianId: 'troll', outcome: 'slain' });
		// No troll, ever again.
		s.nextGeneration();
		s.enter('village');
		s.enter('test-deck');
		expect(s.state()).toBeNull();
	});

	it('stepping off the deck while it sits spares it, without leaving the room', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		s.step(0.2);
		expect(s.names()).not.toContain('guardian:resolved');
		offDeck(s);
		s.step(0.1);
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ guardianId: 'troll', roomId: 'test-deck', outcome: 'spared', generation: 1 });
		expect(s.kingdom.get().guardians.troll).toMatchObject({ spared: 1, disposition: 'friendly' });
		// It gets up and steps aside, and can't be slain any more.
		expect(s.state()?.state).toBe('friendly');
		expect(troll(s)).toBeUndefined();
	});

	it('leaving by a door while it sits spares it too; dying beside it does not', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		s.enter('village');
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ outcome: 'spared' });

		const t = setup();
		enterDeck(t);
		onDeck(t);
		bringTrollLow(t);
		t.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'test-deck', sourceId: 'debug' });
		offDeck(t);
		t.step(0.1);
		t.enter('village');
		expect(t.names()).not.toContain('guardian:resolved');
	});

	const post = (s: ReturnType<typeof setup>) => s.entities.interactables.get('test-deck:toll:toll-post');
	const talkTo = (s: ReturnType<typeof setup>) => s.entities.interactables.get('test-deck:npc:troll');
	const payloads = (s: ReturnType<typeof setup>, type: string) => s.events.filter((e) => e.type === type).map((e) => e.payload);
	/** loot/'s side of pouch:spend (#279): spend from a pouch of `coins`, or refuse a short one. */
	const pouchOf = (s: ReturnType<typeof setup>, coins: number) =>
		s.bus.on('pouch:spend', (p) => {
			if (p.coins <= coins) s.bus.emit('pouch:spent', { ...p, pouch: (coins -= p.coins) });
			else s.bus.emit('pouch:refused', { ...p, pouch: coins });
		});

	it('the post pays the toll on interact, through pouch:spend, and the troll steps aside', () => {
		const s = setup();
		pouchOf(s, 45);
		enterDeck(s);
		expect(post(s)).toMatchObject({ prompt: 'prompt.pay-toll', labelled: true });
		expect(t(post(s)!.prompt)).toBe(`Pay ${TOLLS.troll}`);
		expect(post(s)!.enabled()).toBe(true);
		post(s)!.interact();
		expect(payloads(s, 'pouch:spend')).toEqual([expect.objectContaining({ coins: 30, reason: 'toll' })]);
		expect(payloads(s, 'guardian:toll')).toEqual([{ guardianId: 'troll', roomId: 'test-deck', coins: 30, generation: 1 }]);
		expect(payloads(s, 'guardian:resolved')).toEqual([{ guardianId: 'troll', roomId: 'test-deck', outcome: 'paid', generation: 1, seal: { id: 'river-seal', broken: false } }]);
		// guardian:toll comes first, then the outcome.
		expect(s.names().indexOf('guardian:toll')).toBeLessThan(s.names().indexOf('guardian:resolved'));
		const heirName = s.kingdom.get().heir.name;
		expect(s.kingdom.get().guardians.troll).toMatchObject({ paid: 1, lastOutcome: 'paid', disposition: 'wary', deeds: [{ generation: 1, heirName, outcome: 'paid' }] });
		expect(cues(s)).toContain('toll-coins');
		expect(payloads(s, 'npc:talked')).toEqual([{ npcId: 'troll', roomId: 'test-deck' }]);
		// It steps aside, can't be fought, and the deck no longer starts a fight. The post is done for this heir.
		expect(s.state()?.state).toBe('friendly');
		expect(troll(s)).toBeUndefined();
		onDeck(s);
		s.step(3);
		expect(s.state()?.state).toBe('friendly');
		expect(post(s)!.enabled()).toBe(false);
		// The seal it keeps is ready, and breaking it carries the toll.
		s.enter('river-seal');
		s.entities.interactables.get('seal:river-seal')!.interact();
		expect(payloads(s, 'seal:broken')[0]).toMatchObject({ sealId: 'river-seal', outcome: 'paid' });
	});

	it('a short pouch is refused: nothing is recorded, the troll answers, and the post stays open', () => {
		const s = setup();
		pouchOf(s, 12);
		enterDeck(s);
		post(s)!.interact();
		expect(payloads(s, 'pouch:refused')).toHaveLength(1);
		expect(s.names()).not.toContain('guardian:toll');
		expect(s.names()).not.toContain('guardian:resolved');
		expect(payloads(s, 'npc:talked')).toEqual([{ npcId: 'troll', roomId: 'test-deck' }]);
		expect(s.state()?.state).toBe('guard');
		expect(post(s)!.enabled()).toBe(true);
		// A retry is a fresh request: loot/ ignores an id it has answered (#279).
		post(s)!.interact();
		const ids = payloads(s, 'pouch:spend').map((p) => (p as { requestId: string }).requestId);
		expect(ids).toHaveLength(2);
		expect(new Set(ids).size).toBe(2);
		expect(ids[0]).toMatch(/^toll:test-deck:1:\d+$/);
	});

	it('one press pays once while loot/ has not answered', () => {
		const s = setup();
		enterDeck(s);
		post(s)!.interact();
		post(s)!.interact();
		expect(post(s)!.enabled()).toBe(false);
		expect(payloads(s, 'pouch:spend')).toHaveLength(1);
		// A stray answer to some other request changes nothing.
		s.bus.emit('pouch:spent', { requestId: 'shop:1', coins: 30, reason: 'shop', pouch: 0 });
		expect(s.names()).not.toContain('guardian:resolved');
	});

	it('a fight closes the post; striking it or stepping on never pays', () => {
		const s = setup();
		pouchOf(s, 99);
		enterDeck(s);
		strike(s, 1);
		s.step(0.1);
		expect(s.state()?.state).not.toBe('guard');
		expect(post(s)!.enabled()).toBe(false);
		expect(talkTo(s)!.enabled()).toBe(false);
		expect(s.names()).not.toContain('pouch:spend');
		expect(s.names()).not.toContain('npc:talked');
	});

	it('talks through npc:talked while it guards or stands aside, at its head, never mid-fight', () => {
		const s = setup();
		enterDeck(s);
		const t = talkTo(s)!;
		expect(t).toMatchObject({ prompt: 'prompt.talk', radius: 7 });
		expect(t.position()).toMatchObject({ x: 0, y: 3, z: 8 });
		// From the bank south of the deck, where talking can't start the fight.
		expect(Math.hypot(0 - t.position().x, deck.z + deck.d / 2 + 1 - t.position().z)).toBeLessThanOrEqual(t.radius);
		expect(t.enabled()).toBe(true);
		t.interact();
		expect(payloads(s, 'npc:talked')).toEqual([{ npcId: 'troll', roomId: 'test-deck' }]);
		onDeck(s);
		s.step(TROLL.intro + 0.1);
		expect(t.enabled()).toBe(false);
		bringTrollLow(s);
		expect(t.enabled()).toBe(false);
	});

	it('sparing confirms at once: a laugh and a line at the step off, with the outcome', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		s.step(0.2);
		const before = s.events.length;
		offDeck(s);
		s.step(1 / 60);
		const now = s.events.slice(before).map((e) => e.type);
		expect(now).toEqual(expect.arrayContaining(['guardian:resolved', 'npc:talked']));
		expect(s.events.slice(before).some((e) => e.type === 'fx:sound' && (e.payload as { cue: string }).cue === 'troll-laugh')).toBe(true);
		expect(talkTo(s)!.enabled()).toBe(true);
		expect(s.kingdom.get().guardians.troll?.deeds).toEqual([{ generation: 1, heirName: s.kingdom.get().heir.name, outcome: 'spared' }]);
	});

	it('remembers: after a toll the next heir is asked again; after a spare it lets them pass free', () => {
		const s = setup();
		pouchOf(s, 99);
		enterDeck(s);
		post(s)!.interact();
		s.nextGeneration();
		s.enter('village');
		enterDeck(s);
		expect(s.state()).toMatchObject({ state: 'guard', disposition: 'wary' });
		expect(post(s)!.enabled()).toBe(true);

		const t = setup();
		enterDeck(t);
		onDeck(t);
		bringTrollLow(t);
		offDeck(t);
		t.step(0.1);
		t.nextGeneration();
		t.enter('village');
		enterDeck(t);
		expect(t.state()).toMatchObject({ state: 'friendly', disposition: 'friendly' });
		expect(post(t)!.enabled()).toBe(false);
		expect(talkTo(t)!.enabled()).toBe(true);
		expect(troll(t)).toBeUndefined();
	});

	it('gives its gift once, to the heir after one it let past, two generations after the spare', () => {
		const s = setup();
		const gifts = () => payloads(s, 'item:granted');
		// Generation 1 spares it.
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		offDeck(s);
		s.step(0.1);
		// Generation 2 walks past it to the seal, and comes back: no gift for the heir who passed.
		s.nextGeneration();
		s.enter('village');
		enterDeck(s);
		onDeck(s, 6);
		s.step(1);
		expect(gifts()).toEqual([]);
		s.enter('river-seal');
		expect(s.kingdom.get().guardians.troll?.lastOutcome).toBe('passed');
		enterDeck(s);
		onDeck(s, 6);
		s.step(1);
		expect(gifts()).toEqual([]);
		// Generation 3: nothing until the heir comes near, then the gift, a push-in, a laugh and a line.
		s.nextGeneration();
		s.enter('village');
		enterDeck(s);
		s.entities.player!.position.set(5, 0, 12.5);
		s.step(1);
		expect(gifts()).toEqual([]);
		onDeck(s, 6);
		s.step(1 / 60);
		expect(payloads(s, 'cinematic:request').at(-1)).toMatchObject({ id: 'troll-gift', focus: { z: 7 } });
		expect(cues(s)).toContain('troll-laugh');
		// It turns to the heir and holds the iron out; nothing is theirs until it lands, and it says nothing yet.
		const talksBefore = payloads(s, 'npc:talked').length;
		expect(s.state()).toMatchObject({ x: expect.any(Number), state: 'friendly' });
		expect(gifts()).toEqual([]);
		expect(s.kingdom.get().guardians.troll?.gifted).toBe(false);
		s.step(GIFT_BEATS.land / 1000 - 0.1);
		expect(gifts()).toEqual([]);
		expect(payloads(s, 'npc:talked')).toHaveLength(talksBefore);
		// It speaks as the iron lands, after `gifted` is saved: story/ picks the gift's line from that fact.
		let giftedAtTalk: boolean | undefined;
		s.bus.on('npc:talked', () => void (giftedAtTalk = s.kingdom.get().guardians.troll?.gifted));
		s.step(0.15);
		expect(gifts()).toEqual([{ itemId: 'bridge-iron', source: 'gift' }]);
		expect(s.kingdom.get().guardians.troll?.gifted).toBe(true);
		expect(payloads(s, 'npc:talked')).toHaveLength(talksBefore + 1);
		expect(giftedAtTalk).toBe(true);
		expect(s.names().lastIndexOf('item:granted')).toBeLessThan(s.names().lastIndexOf('npc:talked'));
		// No talking over the shot. With no camera here to end it, it ends on time.
		expect(talkTo(s)!.enabled()).toBe(false);
		s.step(1);
		expect(talkTo(s)!.enabled()).toBe(false);
		s.step(2);
		expect(talkTo(s)!.enabled()).toBe(true);
		// Never again, not even after a reload.
		s.step(2);
		const again = setup(s.storage);
		expect(again.kingdom.get().guardians.troll).toMatchObject({ gifted: true, lastOutcome: 'passed' });
		again.nextGeneration();
		again.enter('test-deck');
		again.entities.player!.position.set(0, 0, 6);
		again.step(2);
		expect(again.events.some((e) => e.type === 'item:granted')).toBe(false);
		expect(gifts()).toHaveLength(1);
	});

	/** A kingdom two generations into the troll's friendship, its gift due, with the heir on the bank. */
	const giftDue = () => {
		const s = setup();
		s.kingdom.update((k) => {
			k.generation = 3;
			k.guardians.troll = { met: [1, 2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'passed', disposition: 'friendly', deeds: [] };
		});
		enterDeck(s);
		return s;
	};

	it('a skipped gift is still given, once', () => {
		const s = giftDue();
		onDeck(s, 6);
		s.step(1.3);
		expect(payloads(s, 'item:granted')).toEqual([]);
		expect(payloads(s, 'npc:talked')).toEqual([]);
		s.bus.emit('cinematic:ended', { id: 'troll-gift' });
		expect(payloads(s, 'item:granted')).toEqual([{ itemId: 'bridge-iron', source: 'gift' }]);
		// The skip still gets its line, once.
		expect(payloads(s, 'npc:talked')).toHaveLength(1);
		expect(talkTo(s)!.enabled()).toBe(true);
		s.step(5);
		expect(payloads(s, 'item:granted')).toHaveLength(1);
		expect(payloads(s, 'npc:talked')).toHaveLength(1);
	});

	it('a reload before the iron lands replays the moment and gives it once', () => {
		const s = giftDue();
		onDeck(s, 6);
		s.step(1);
		expect(payloads(s, 'cinematic:request').at(-1)).toMatchObject({ id: 'troll-gift' });
		// The tab closes here: nothing was granted or saved as given.
		const again = setup(s.storage);
		expect(again.kingdom.get().guardians.troll?.gifted).toBe(false);
		again.entities.player!.position.set(0, 0, deck.z + deck.d / 2 + 1);
		again.enter('test-deck');
		again.entities.player!.position.set(0, 0, 6);
		again.step(4);
		expect(payloads(again, 'cinematic:request').at(-1)).toMatchObject({ id: 'troll-gift' });
		expect(payloads(again, 'item:granted')).toEqual([{ itemId: 'bridge-iron', source: 'gift' }]);
		again.step(5);
		expect(payloads(again, 'item:granted')).toHaveLength(1);
	});

	it('a kingdom reset mid-gift drops it: nothing is granted into the new kingdom', () => {
		const s = giftDue();
		onDeck(s, 6);
		s.step(1);
		s.kingdom.reset();
		// The new kingdom's first room.
		s.enter('village');
		s.step(5);
		expect(payloads(s, 'item:granted')).toEqual([]);
		expect(s.kingdom.get().guardians.troll?.gifted ?? false).toBe(false);
		expect(setup(s.storage).kingdom.get().guardians.troll?.gifted ?? false).toBe(false);
	});

	it('a gift cut short by leaving the room is still given, and saved', () => {
		const s = giftDue();
		onDeck(s, 6);
		s.step(0.5);
		s.enter('village');
		// Granted, with no line: nobody is on the bridge to hear it.
		expect(payloads(s, 'npc:talked')).toEqual([]);
		expect(payloads(s, 'item:granted')).toEqual([{ itemId: 'bridge-iron', source: 'gift' }]);
		expect(setup(s.storage).kingdom.get().guardians.troll?.gifted).toBe(true);
	});

	it('the troll stands still and faces the heir while it hands the gift over', () => {
		const s = giftDue();
		// Come at it from the north-east while it is still walking to the rail.
		s.entities.player!.position.set(1.5, 0, 5);
		const at = () => s.state() as unknown as { x: number; z: number };
		s.step(1 / 60);
		expect(payloads(s, 'cinematic:request').at(-1)).toMatchObject({ id: 'troll-gift' });
		const { x, z } = at();
		s.step(2);
		expect(at()).toMatchObject({ x, z });
	});

	it('slain: no troll, no talk and no toll at its post', () => {
		const s = setup();
		pouchOf(s, 99);
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		s.step(KNEEL_GRACE + 0.05);
		strike(s, 1);
		expect(post(s)!.enabled()).toBe(false);
		s.nextGeneration();
		s.enter('village');
		enterDeck(s);
		expect(post(s)).toBeUndefined();
		expect(talkTo(s)).toBeUndefined();
	});

	it('a slain troll leaves its seal ready for every later heir, even if its slayer died first', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		s.step(KNEEL_GRACE + 0.05);
		strike(s, 1);
		// The slayer dies before reaching the seal.
		s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'test-deck', sourceId: 'debug' });
		s.nextGeneration();
		s.bus.emit('run:started', { generation: 2, heirName: 'Brenna' } as never);
		s.enter('village');
		s.enter('river-seal');
		const seal = s.entities.interactables.get('seal:river-seal')!;
		expect(seal.enabled()).toBe(true);
		seal.interact();
		// This heir never met the troll, so the seal doesn't name them its slayer.
		expect(payloads(s, 'seal:broken').at(-1)).toMatchObject({ sealId: 'river-seal', generation: 2, outcome: 'passed' });
		expect(s.kingdom.get().seals['river-seal']).toMatchObject({ generation: 2, outcome: 'passed' });
		expect(s.kingdom.get().guardians.troll).toMatchObject({ slain: 1, met: [1] });
	});

	it('a troll still at the bridge bars its seal until this heir passes, pays or spares it', () => {
		const s = setup();
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		offDeck(s);
		s.step(0.1);
		// The next heir reaches the seal without crossing the bridge: not ready.
		s.nextGeneration();
		s.enter('village');
		s.enter('river-seal');
		expect(s.entities.interactables.get('seal:river-seal')!.enabled()).toBe(false);
		// Walking past the friendly troll to the seal resolves it as passed.
		enterDeck(s);
		s.enter('river-seal');
		expect(s.entities.interactables.get('seal:river-seal')!.enabled()).toBe(true);
	});

	it('tells the start and end of its fight, with no gaps between blows (#571)', () => {
		const s = setup();
		const told = () => payloads(s, 'guardian:fighting').map((p) => (p as { on: boolean }).on);
		enterDeck(s);
		s.step(5);
		expect(told()).toEqual([]);
		onDeck(s);
		s.step(20);
		expect(told()).toEqual([true]);
		bringTrollLow(s);
		s.step(1);
		expect(told()).toEqual([true]);
		offDeck(s);
		s.step(0.1);
		expect(told()).toEqual([true, false]);
		// The stag fights from the start, and leaving ends it.
		s.enter('glade');
		s.step(1);
		s.enter('village');
		expect(told()).toEqual([true, false, true, false]);
	});

	it('the room data\'s barringKeeper agrees with the seal, heir after heir (#571)', () => {
		const s = setup();
		const agree = (bars: boolean) => {
			s.enter('river-seal');
			expect(barringKeeper(s.kingdom.get(), 'river-seal')).toBe(bars ? 'troll' : null);
			expect(s.entities.interactables.get('seal:river-seal')!.enabled()).toBe(!bars);
		};
		agree(true);
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		offDeck(s);
		s.step(0.1);
		agree(false);
		s.nextGeneration();
		s.enter('village');
		agree(true);
		enterDeck(s);
		agree(false);
	});

	it('the stag and the troll keep separate memories', () => {
		const s = setup();
		s.enter('glade');
		enterDeck(s);
		expect(Object.keys(s.kingdom.get().guardians).sort()).toEqual(['old-stag', 'troll']);
		expect(s.kingdom.get().guardians.troll?.met).toEqual([1]);
	});

	it('says which seal a resolved guardian keeps, and whether it still stands (hud/ reads it)', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		expect(s.events.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ guardianId: 'old-stag', seal: { id: 'seal-stone', broken: false } });
		s.entities.interactables.get('seal:seal-stone')!.interact();
		// The forest seal is broken; the troll's own seal still stands, so the way to it is news.
		enterDeck(s);
		onDeck(s);
		bringTrollLow(s);
		offDeck(s);
		s.step(0.1);
		expect(payloads(s, 'guardian:resolved').at(-1)).toMatchObject({ guardianId: 'troll', outcome: 'spared', seal: { id: 'river-seal', broken: false } });
		// A later heir, once the river seal is broken too.
		s.enter('river-seal');
		s.entities.interactables.get('seal:river-seal')!.interact();
		s.nextGeneration();
		s.enter('village');
		s.enter('glade');
		s.enter('seal');
		expect(payloads(s, 'guardian:resolved').at(-1)).toMatchObject({ guardianId: 'old-stag', outcome: 'passed', seal: { id: 'seal-stone', broken: true } });
	});

	it('after the river seal, the caption points at the castle gate and light runs to the portcullis (#215)', () => {
		const s = setup();
		const sealOf = () => s.debugSnapshot().seal as { way: { run: number; glow: number } };
		const afterSeal = () => payloads(s, 'bark:show').filter((p) => (p as { id: string }).id === 'seal-after');
		const gateBars = () => {
			const bars: unknown[] = [];
			s.scene.traverse((o) => void (o.name === 'guardian:seal-way:bar' && bars.push(o)));
			return bars;
		};
		pouchOf(s, 45);
		enterDeck(s);
		post(s)!.interact();
		s.enter('river-seal');
		expect(sealOf().way).toEqual({ run: 0, glow: 0 });
		expect(gateBars().length).toBeGreaterThan(3);
		s.entities.interactables.get('seal:river-seal')!.interact();
		s.step(1.5);
		expect(sealOf().way.run).toBe(0);
		// The light sets off after the burst and reaches the gate while the lines are up.
		s.step(1);
		expect(sealOf().way.run).toBeGreaterThan(0);
		expect(sealOf().way.run).toBeLessThan(1);
		s.step(1);
		expect(sealOf().way).toEqual({ run: 1, glow: 1 });
		// The shot ends (or is skipped): the caption names the gate, and the gate stays lit while it is up.
		s.bus.emit('cinematic:ended', { id: 'seal-break:kneel' });
		expect(afterSeal()).toHaveLength(1);
		expect(afterSeal()[0]).toMatchObject({ text: 'The river seal is broken. The castle past the gate is still to come.', durationMs: 7000 });
		s.step(6.9);
		expect(sealOf().way).toEqual({ run: 1, glow: 1 });
		s.step(1.5);
		expect(sealOf().way.glow).toBe(0);
		// A later visit: the seal is spent and nothing points anywhere.
		s.enter('village');
		s.enter('river-seal');
		s.step(1);
		expect(sealOf().way).toEqual({ run: 0, glow: 0 });
	});

	it('a skipped river seal still lights the whole way to the gate', () => {
		const s = setup();
		pouchOf(s, 45);
		enterDeck(s);
		post(s)!.interact();
		s.enter('river-seal');
		s.entities.interactables.get('seal:river-seal')!.interact();
		s.step(2);
		s.bus.emit('cinematic:ended', { id: 'seal-break:kneel' });
		expect((s.debugSnapshot().seal as { way: unknown }).way).toEqual({ run: 1, glow: 1 });
	});

	it('the forest seal has no gate beyond it: no light runs anywhere', () => {
		const s = setup();
		s.enter('glade');
		bringLow(s);
		s.enter('seal');
		let bars = 0;
		s.scene.traverse((o) => void (o.name === 'guardian:seal-way:bar' && bars++));
		expect(bars).toBe(0);
	});
});

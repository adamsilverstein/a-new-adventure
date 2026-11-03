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
import type { RoomDef } from '../world/rooms';
import { createGuardianSystem } from '.';
import { FORMS, KNEEL_GRACE } from './tuning';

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
const ROOMS = { glade, seal: sealRoom, village };

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const events: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => events.push({ type, payload }));
	const position = new Vector3(0, 0, 11);
	entities.player = { position, facing: new Vector3(0, 0, -1), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	const kingdom = new KingdomStore(storage, bus, 'k', 1);
	const ctx = { bus, entities, kingdom, scene: new Scene(), run: newRunState(), debug: new Debug(), rng: new Rng(1) } as unknown as GameContext;
	const system = createGuardianSystem(ROOMS);
	system.init(ctx);
	let current: string | null = null;
	const enter = (roomId: string) => {
		if (current) bus.emit('room:exited', { roomId: current });
		current = roomId;
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	};
	const step = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds * 60); i++) system.update!(1 / 60);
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
	const state = () => (ctx.debug.snapshot().guardian as { state: string; form: string; disposition: string } | null);
	const debugSnapshot = () => ctx.debug.snapshot();
	return { bus, kingdom, enter, step, stag, hit, nextGeneration, names, events, state, storage, entities, debugSnapshot };
}

/** Beat it down to its kneel. */
function bringLow(s: ReturnType<typeof setup>): void {
	while (s.state()?.state !== 'kneel') s.hit(2);
}

const showOf = (s: ReturnType<typeof setup>) => s.debugSnapshot().sealShow as { ms: number; rooms: string[] } | null;

describe('guardian system', () => {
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
		for (let i = 0; i < 600 && !['recover', 'dazed'].includes(s.state()?.state ?? ''); i++) s.step(1 / 60);
		s.hit(100);
		expect(s.state()?.state).toBe('kneel');
		expect(s.names()).toContain('guardian:yielded');
		expect(s.names()).not.toContain('guardian:resolved');
		// Nothing can hurt it during the grace.
		expect(s.stag()).toBeUndefined();
		s.step(KNEEL_GRACE + 0.05);
		expect(s.stag()?.health).toBeGreaterThan(0);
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
		s.step(3);
		expect(s.names().filter((n) => n === 'enemy:attack')).toEqual([]);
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

	it('stages the seal break with a montage of the rooms the family changed, and clears on cinematic:ended', () => {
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
		expect(afterSeal()[0]!.payload).toMatchObject({ text: 'The seal is broken. Go home and tell the family.', speaker: null, position: null, channel: 'bark' });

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

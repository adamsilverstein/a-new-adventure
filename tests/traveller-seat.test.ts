import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { DANGER } from '@core/danger';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics, groups, Layer } from '@core/physics';
import { MemoryStorage } from '@core/storage';
import type { RoomStateId } from '@core/types';
import * as RiverKit from '@art/kit/river/index';
import { Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, expect, it } from 'vitest';
import { createSurprisesSystem } from '../src/systems/surprises';
import { mayAmbush } from '../src/systems/surprises/rules';
import { buildRoom } from '../src/systems/world/build';
import { createMaterials } from '../src/systems/world/materials';
import { ROOMS, spawnsIn } from '../src/systems/world/rooms';

/** Where the wounded traveller sits, and lies if nobody stops (#588): in every room as built, in every state it can be in. */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
/** Metres: how wide a way past they leave, how wide an heir is, how thick a traveller is, and how near counts as past them. */
const WAY = 1.6;
const HEIR = 0.9;
const BODY = 0.42;
const ROUND = 4.5;
const STEP = 0.25;

const mats = createMaterials();
const physics = await createPhysics();
const places = Object.values(ROOMS).flatMap((room) => (Object.keys(room.states) as RoomStateId[]).map((state) => [room.id, state] as const)).filter(([id, state]) => mayAmbush(id, state));
const sat = new Set<string>();

type Surprise = { here: { kind: string; at: { x: number; z: number } } | null };

type Room = ReturnType<typeof build>;

function build(id: string, stateId: RoomStateId) {
	const bus = new EventBus<GameEvents>();
	const ctx = { scene: new Scene(), camera: new PerspectiveCamera(), physics, bus, entities: new Entities(), debug: new Debug(), run: newRunState(), options: {}, kingdom: new KingdomStore(new MemoryStorage(), bus, 'seat', 1), overlay: null } as unknown as GameContext;
	const def = ROOMS[id]!;
	const room = buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: def.area === 'river' ? RiverKit : null }, def, def.states[stateId]!);
	physics.world.step();
	return room;
}

/** A family's save, in a room already built. */
function enter(room: Room, id: string, stateId: RoomStateId, seed: number) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const scene = new Scene();
	const debug = new Debug();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'seat', seed);
	// Without physics of its own: what is measured is the room before they came.
	const system = createSurprisesSystem();
	system.init({ scene, physics: null, bus, entities, debug, options: {}, kingdom, time: { speed: 1 }, overlay: null } as unknown as GameContext);
	const page: { __game?: { do(action: string): unknown } } = {};
	debug.install(page, {});
	entities.currentRoomId = id;
	entities.dry = room.dry;
	kingdom.room(id).stateId = stateId;
	const here = () => (debug.snapshot().surprise as Surprise).here;
	return {
		kingdom, room, def: ROOMS[id]!, scene, here,
		seat: () => (page.__game!.do('seatTraveller'), here()),
		walkIn: () => {
			bus.emit('room:entered', { roomId: id, stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			// Their place is looked for a little in each step.
			for (let i = 0; i < 2000 && !here(); i++) system.update!(0);
			return here();
		},
	};
}

/** What is wrong with where they are. */
function faults({ room, def, scene, here }: ReturnType<typeof enter>, stateId: RoomStateId, seed: number): string[] {
	const { at } = here()!;
	const wrong: string[] = [];
	scene.updateMatrixWorld(true);
	let wet = 0;
	scene.children.find((o) => o.name.startsWith('traveller:'))!.traverse((o) => {
		if (!(o instanceof Mesh)) return;
		const points = o.geometry.getAttribute('position');
		for (let i = 0; i < points.count; i++) {
			const p = new Vector3().fromBufferAttribute(points, i).applyMatrix4(o.matrixWorld);
			if (!room.dry(p.x, p.z)) wet++;
		}
	});
	if (wet) wrong.push(`${wet} points over water`);
	for (let level = 0; level <= DANGER.max; level++) for (const s of spawnsIn(def, stateId, level, seed)) {
		const far = Math.hypot(s.x - at.x, s.z - at.z);
		if (far < 3) wrong.push(`${s.id} at ${far.toFixed(1)} m`);
	}
	return wrong;
}

/** Whether they leave a way past: whoever could walk from one side of them to the other still can, and where it was `WAY` wide it still is. */
function blocks({ room, def, here }: ReturnType<typeof enter>): string[] {
	const { at } = here()!;
	const { rapier, world } = physics;
	const n = Math.ceil(ROUND / STEP);
	const wrong: string[] = [];
	for (const wide of [HEIR, WAY]) {
		const r = wide / 2;
		const ball = new rapier.Cylinder(0.3, r - 0.01);
		const free = new Map<string, { x: number; z: number; off: number }>();
		for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
			const p = { x: at.x + i * STEP, z: at.z + j * STEP, off: Math.hypot(i, j) * STEP };
			if (p.off > ROUND || Math.abs(p.x) > def.size.width / 2 - r || Math.abs(p.z) > def.size.depth / 2 - r) continue;
			if (room.gaps.some((g) => Math.hypot(Math.max(0, Math.abs(p.x - g.x) - g.w / 2), Math.max(0, Math.abs(p.z - g.z) - g.d / 2)) < r)) continue;
			if (world.intersectionWithShape({ x: p.x, y: 0.5, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, ball, rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, Layer.static))) continue;
			free.set(`${i},${j}`, p);
		}
		/** Which piece of floor each spot at the edge is on. */
		const pieces = (open: (p: { off: number }) => boolean) => {
			const of = new Map<string, number>();
			let piece = 0;
			for (const [start, p] of free) {
				if (of.has(start) || !open(p)) continue;
				const queue = [start];
				of.set(start, ++piece);
				for (const key of queue) {
					const [i, j] = key.split(',').map(Number) as [number, number];
					for (const next of [`${i + 1},${j}`, `${i - 1},${j}`, `${i},${j + 1}`, `${i},${j - 1}`]) {
						const q = free.get(next);
						if (!q || of.has(next) || !open(q)) continue;
						of.set(next, piece);
						queue.push(next);
					}
				}
			}
			return of;
		};
		const before = pieces(() => true);
		const after = pieces((p) => p.off >= BODY + r - STEP / 2);
		const became = new Map<number, number>();
		for (const [key, p] of free) {
			if (p.off < ROUND - STEP * 2) continue;
			const [was, is] = [before.get(key)!, after.get(key)!];
			if ((became.get(was) ?? is) !== is) {
				wrong.push(`no way ${wide} m wide past`);
				break;
			}
			became.set(was, is);
		}
	}
	return wrong;
}

afterAll(() => {
	// Enough of them have a place that every heir passes some.
	for (const area of ['forest', 'river']) expect(new Set([...sat].filter((id) => ROOMS[id]!.area === area)).size, area).toBeGreaterThanOrEqual(4);
});

it.each(places)('sits dry, clear of every enemy, with room to walk past: %s:%s', (id, stateId) => {
	const wrong: string[] = [];
	const seen = new Set<string>();
	const room = build(id, stateId);
	for (const seed of SEEDS) {
		const g = enter(room, id, stateId, seed);
		const spot = g.seat();
		if (!spot) continue;
		sat.add(id);
		const key = `${spot.at.x},${spot.at.z}`;
		wrong.push(...faults(g, stateId, seed).map((f) => `seed ${seed} ${key}: ${f}`));
		if (!seen.has(key)) wrong.push(...blocks(g).map((f) => `${key}: ${f}`));
		seen.add(key);
	}
	room.dispose();
	expect(wrong).toEqual([]);
});

it.each(places)('has a grave that is dry, clear of every enemy, with room to walk past, whatever became of the room since: %s:%s', (id, stateId) => {
	const wrong: string[] = [];
	const seed = 3;
	const first = build(id, stateId);
	const spot = enter(first, id, stateId, seed).seat();
	first.dispose();
	if (!spot) return;
	for (const later of Object.keys(ROOMS[id]!.states) as RoomStateId[]) {
		const room = build(id, later);
		const g = enter(room, id, later, seed);
		g.kingdom.update((s) => void (s.generation = 2));
		g.kingdom.slice('surprises', () => ({ generation: 2, rooms: 0, done: true, last: null, traveller: { generation: 1, heir: 'Bram', roomId: id, ...spot.at, helped: false, repaid: null, mourned: false } }));
		const grave = g.walkIn();
		if (!grave) wrong.push(`${later}: no grave`);
		else {
			expect(grave.kind).toBe('cairn');
			wrong.push(...[...faults(g, later, seed), ...blocks(g)].map((f) => `${later} ${grave.at.x},${grave.at.z}: ${f}`));
			if (later === stateId) expect(grave.at).toEqual(spot.at);
		}
		room.dispose();
	}
	expect(wrong).toEqual([]);
});

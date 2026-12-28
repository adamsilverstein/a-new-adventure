import type { GameContext } from '@core/context';
import { EventBus } from '@core/bus';
import { Entities } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { MemoryStorage } from '@core/storage';
import { kit } from '@art/kit/index';
import { MAX_GLOWS } from '@art/look/atmosphere';
import { finish } from '@art/kit/living/field';
import { WOODS_REACH } from '@art/kit/nature';
import * as RiverKit from '@art/kit/river/index';
import { Box3, Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { type BuiltRoom, buildRoom, type BuildEnv } from './build';
import { floorPlan, groundInput } from './floor-plan';
import { prepareGround } from './living';
import { lightRoom } from './lamps';
import { createMaterials } from './materials';
import { ROOMS } from './rooms';
import { LANDMARKS } from './wildness';

const physics = await createPhysics();
const mats = createMaterials();

/** Build a room as the game does, every door unchanged. */
function build(roomId: string, stateId = 'base', opts: { changed?: Record<string, string>; causes?: ('died' | 'banked')[]; env?: Partial<BuildEnv> } = {}): { room: BuiltRoom; ctx: GameContext } {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'build-test', 1);
	const ctx = { scene: new Scene(), camera: new PerspectiveCamera(), physics, bus, kingdom, entities: new Entities(), run: { roomsVisited: [] }, settings: { get: () => ({ textScale: 1 }) }, overlay: { querySelector: () => null, querySelectorAll: () => [] } } as unknown as GameContext;
	for (const [id, state] of Object.entries(opts.changed ?? {})) kingdom.room(id).stateId = state;
	for (const [i, cause] of (opts.causes ?? []).entries()) kingdom.update((s) => void s.history.push({ generation: i + 1, heirName: 'Aldric', cause, roomId: null, coinsBanked: 0, coinsLost: 0 }));
	const def = ROOMS[roomId]!;
	const room = buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: RiverKit, ...opts.env }, def, def.states[stateId]!);
	return { room, ctx };
}

const shown = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverseVisible((c) => c instanceof Mesh && out.push(c));
	return out;
};

/** The landmark standing in a boundary, if it has one. */
const landmarkOf = (o: Object3D): unknown => {
	let found: unknown;
	o.traverse((c) => (found ??= c.userData.landmark));
	return found;
};

describe("the family's doorstep", () => {
	const flowers = (...causes: ('died' | 'banked')[]) => {
		const { room } = build('village', 'base', { causes });
		const found = room.group.getObjectByName('kit:doorstep-flowers') ?? null;
		if (found) {
			room.group.updateMatrixWorld(true);
			const box = new Box3().setFromObject(found);
			// On the step before the door, which is 1.36 m wide about x -7.35, and as wide as an heir's shoulders.
			expect(box.min.x).toBeGreaterThan(-7.35 - 0.68);
			expect(box.max.x).toBeLessThan(-7.35 + 0.68);
			expect(box.max.x - box.min.x).toBeGreaterThan(0.6);
			expect(box.min.z).toBeGreaterThan(-4.6);
		}
		room.dispose();
		return found !== null;
	};

	it("has flowers while the last heir's life ended in a fall, as story/'s place.home line says (#666)", () => {
		expect(flowers()).toBe(false);
		expect(flowers('died')).toBe(true);
		expect(flowers('banked', 'died')).toBe(true);
		expect(flowers('died', 'banked')).toBe(false);
	});
});

describe('buildRoom', () => {
	it.each(['base', 'mended', 'fallen'])("draws the ruined bridge's boards as far as its floor carries, and no further than a splinter over the holes (#688): %s", (stateId) => {
		const { room } = build('ruined-bridge', stateId);
		room.group.updateMatrixWorld(true);
		const down = new Vector3(0, -1, 0);
		/** Something drawn at floor height there. The seams between boards are narrower than a hand, so it looks to both sides of one. */
		const deck = new Box3(new Vector3(-2.5, -0.15, -11), new Vector3(2.5, 0.3, 11));
		const boards = shown(room.group).filter((m) => new Box3().setFromObject(m).intersectsBox(deck));
		const boarded = (x: number, z: number, near = [[0, 0], [0, -0.06], [0, 0.06], [-0.06, 0], [0.06, 0]]) => near.some(([dx, dz]) => new Raycaster(new Vector3(x + dx!, 0.3, z + dz!), down, 0, 0.45).intersectObjects(boards, false).length > 0);
		const bare: string[] = [];
		const afloat: string[] = [];
		const { dry } = room;
		for (let x = -2.35; x < 2.4; x += 0.47)
			for (let z = -10.95; z < 11; z += 0.1) {
				if (dry(x, z) && dry(x, z - 0.05) && dry(x, z + 0.05) && dry(x - 0.05, z) && dry(x + 0.05, z) && !boarded(x, z)) bare.push(`${x.toFixed(2)},${z.toFixed(2)}`);
				if (!dry(x, z) && !dry(x, z - 0.4) && !dry(x, z + 0.4) && !dry(x - 0.4, z) && !dry(x + 0.4, z) && boarded(x, z, [[0, 0]])) afloat.push(`${x.toFixed(2)},${z.toFixed(2)}`);
			}
		expect(bare).toEqual([]);
		if (stateId === 'base') expect(afloat).toEqual([]);
		room.dispose();
	});

	it("draws the troll's club by his cairn, clear of the heir's body wherever they can stand", () => {
		const { room } = build('bridge-foot', 'cairn');
		room.group.updateMatrixWorld(true);
		const club = shown(room.group.getObjectByName('block:fallen-log-club')!)[0]!;
		expect(club.geometry.getAttribute('position').count).toBe(shown(RiverKit.riverKit.trollClub())[0]!.geometry.getAttribute('position').count);
		const blocks = ROOMS['bridge-foot']!.states['cairn']!.blocks.filter((b) => b.id === 'troll-cairn' || b.id === 'fallen-log-club');
		expect(blocks).toHaveLength(2);
		// The heir's centre stays its radius off a block, and nothing of the club is within half a body's width of it.
		const RADIUS = 0.45;
		const HALF_WIDTH = 0.25;
		const outOfReach = (x: number, z: number) =>
			blocks.some((b) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2)) <= RADIUS);
		const p = club.geometry.getAttribute('position');
		const v = new Vector3();
		let clipped = 0;
		for (let i = 0; i < p.count; i++) {
			v.fromBufferAttribute(p, i).applyMatrix4(club.matrixWorld);
			for (let a = 0; a < 16; a++) {
				if (!outOfReach(v.x + Math.sin((a / 8) * Math.PI) * HALF_WIDTH, v.z + Math.cos((a / 8) * Math.PI) * HALF_WIDTH)) clipped++;
			}
		}
		expect(clipped).toBe(0);
		room.dispose();
	});

	it.each([
		['bridge-foot', 'abutment'],
		['river-seal', 'gate-tower'],
	])('gives the two pillars at %s\'s door the same shaft', (roomId, name) => {
		const { room } = build(roomId);
		const [west, east] = ['w', 'e'].map((side) => shown(room.group.getObjectByName(`block:${name}-${side}`)!)[0]!.geometry.getAttribute('position').count);
		expect(west).toBeGreaterThan(0);
		expect(east).toBe(west);
		room.dispose();
	});

	it.each([
		['mushroom-ring', 'base', 'cap-0', 'toadstool'],
		['mushroom-ring', 'scorched', 'ash-cap-0', 'toadstool'],
		['stag-approach', 'fallen', 'great-trunk', 'log'],
		['stag-approach', 'fallen', 'root-ball', 'rootBall'],
		['stag-approach', 'fallen', 'crown', 'fallenCrown'],
		['woodcutter-camp', 'base', 'tent-w', 'tent'],
		['woodcutter-camp', 'scorched', 'tent-ash-w', 'burntTent'],
		['fishers-hut', 'base', 'drying-fence', 'fence'],
	] as const)('%s:%s draws %s with kit.%s, at the size of its block', (roomId, stateId, id, piece) => {
		const make = vi.spyOn(kit, piece);
		const block = ROOMS[roomId]!.states[stateId]!.blocks.find((b) => b.id === id)!;
		build(roomId, stateId).room.dispose();
		expect(make).toHaveBeenCalledWith(expect.objectContaining({ w: block.w, d: block.d, h: block.h }));
		make.mockRestore();
	});

	it('gives every landmark a room names a wall long enough for it', () => {
		const missing: string[] = [];
		for (const [roomId, named] of Object.entries(LANDMARKS)) {
			const { room } = build(roomId);
			const stood = room.group.children.map(landmarkOf);
			room.dispose();
			for (const landmark of named ?? []) if (landmark && !stood.includes(landmark)) missing.push(`${roomId} ${landmark}`);
		}
		expect(missing).toEqual([]);
	});

	it('draws a stump as wide as its block, and the castle gate as a portcullis', () => {
		const stump = vi.spyOn(kit, 'stump');
		build('woodcutter-camp', 'cleared').room.dispose();
		const block = ROOMS['woodcutter-camp']!.states.cleared!.blocks.find((b) => b.id === 'log-stump')!;
		expect(stump).toHaveBeenCalledWith(expect.objectContaining({ w: Math.min(block.w, block.d), h: block.h }));
		const gate = vi.spyOn(RiverKit.riverKit, 'portcullis');
		build('river-seal').room.dispose();
		expect(gate).toHaveBeenCalledWith(expect.objectContaining({ w: 3.6, d: 0.4, h: 3.2 }));
		vi.restoreAllMocks();
	});

	it('gives outdoor rooms living ground and leaves flagstones alone', () => {
		const camp = build('woodcutter-camp').room;
		for (let i = 0; i < 1000 && !camp.living!.stats().grown; i++) camp.living!.step(1 / 60, 1 / 60, []);
		expect(camp.living!.stats().plants).toBeGreaterThan(200);
		expect(camp.stream).toBeNull();
		camp.dispose();
		const cellar = build('cellar').room;
		expect(cellar.living).toBeNull();
		cellar.dispose();
	});

	it('has the ground of a room ready once the room next door has worked it out', () => {
		for (const [id, wet] of [['woodcutter-camp', false], ['reed-shallows', true], ['ruined-bridge', true]] as const) {
			const def = ROOMS[id]!;
			const input = groundInput(def, def.states.base, floorPlan(def, def.states.base, 'base', wet), wet)!;
			const ahead = finish(prepareGround(input));
			const { room } = build(id);
			// The very same facets, so nothing was worked out twice and nothing can look different.
			const floor = room.group.getObjectByName('living:ground') as Mesh;
			expect(floor.geometry.getAttribute('position').array, id).toBe(ahead.laid.position);
			room.dispose();
		}
	});

	it('knows a river room\'s water from its banks', () => {
		const { room } = build('reed-shallows');
		const wet = ROOMS['reed-shallows']!.states.base.blocks.find((b) => b.kind === 'water')!;
		expect(room.stream!.wet(wet.x, wet.z)).toBe(true);
		expect(room.stream!.wet(ROOMS['reed-shallows']!.spawn.x, ROOMS['reed-shallows']!.spawn.z)).toBe(false);
		room.dispose();
	});

	it('knows its dry ground from water, holes and planks that broke (#661)', () => {
		const shallows = build('reed-shallows').room;
		expect(shallows.dry(0, 6.2), 'the shallows').toBe(false);
		expect(shallows.dry(0, 2.75), 'the deep pool').toBe(false);
		expect(shallows.dry(0, 4), 'the bank between them').toBe(true);
		shallows.dispose();
		const bridge = build('ruined-bridge').room;
		expect(bridge.dry(-1.5, -6), 'the missing planks').toBe(false);
		expect(bridge.dry(4.8, 0), 'the river beside the deck').toBe(false);
		expect(bridge.dry(1.5, -6), 'the deck').toBe(true);
		expect(bridge.dry(0, 1), 'a weak plank').toBe(true);
		bridge.breakPlank('plank-1');
		expect(bridge.dry(0, 1), 'the plank, broken').toBe(false);
		bridge.dispose();
	});

	// The models are drawn in code from each block's size, so a state nobody has walked into can still throw or
	// fold a mesh into NaN: all of them, not only the base ones the e2e walks through.
	const everyState = Object.entries(ROOMS).flatMap(([id, def]) => Object.keys(def.states).map((stateId) => [id, stateId] as const));
	it.each(everyState)('builds %s:%s with every mesh a real size and every piece inside its walls', (roomId, stateId) => {
		const { room } = build(roomId, stateId);
		const { width, depth } = ROOMS[roomId]!.size;
		const meshes = shown(room.group);
		expect(meshes.length).toBeGreaterThan(0);
		const broken = meshes.filter((m) => {
			m.geometry.computeBoundingSphere();
			return !(m.geometry.boundingSphere!.radius > 0 && Number.isFinite(m.geometry.boundingSphere!.radius));
		});
		expect(broken.map((m) => `${m.parent?.name}/${m.name}`)).toEqual([]);
		// Rooms are centred on the origin. Every piece stands inside the walls, whose own centres are half a wall
		// further out, and nothing drawn (a hedge's leaves, the current behind its bank) reaches 2 m past them. A landmark
		// leans out over its wall, and the woods beyond are all outside.
		const reach = (o: Object3D) => (o.name === 'woods' ? WOODS_REACH + 1.5 : landmarkOf(o) ? 4.2 : 2);
		const past = (x: number, z: number) => Math.max(Math.abs(x) - width / 2, Math.abs(z) - depth / 2);
		const strays = room.group.children.filter((c) => {
			const box = new Box3().setFromObject(c);
			const drawn = box.isEmpty() ? 0 : Math.max(past(box.min.x, box.min.z), past(box.max.x, box.max.z));
			// Written as "not within", so a NaN counts as a stray.
			return !(past(c.position.x, c.position.z) <= (c.name.startsWith('wall:') ? 0.251 : 0.001) && drawn <= reach(c));
		});
		expect(strays.map((c) => c.name)).toEqual([]);
		room.dispose();
	});

	it('shows no crack on a crate until it is hit, then marks its front and its top', () => {
		const { room, ctx } = build('cellar');
		const crates = ROOMS.cellar!.states.base.props.filter((p) => p.kind === 'crate');
		expect(crates.length).toBeGreaterThan(0);
		for (const { id } of crates) {
			const obj = room.group.getObjectByName(`breakable:${id}`)!;
			const cracks = () => shown(obj).filter((m) => m.material === mats.crack);
			expect(cracks(), `${id} whole`).toEqual([]);
			const target = ctx.entities.damageables.get(`cellar:${id}`)!;
			target.health -= 1;
			target.onHit!({} as never);
			obj.updateWorldMatrix(true, true);
			const boxes = cracks().map((m) => new Box3().setFromObject(m));
			// The lid's boards lie at 0.84 m, its battens at 0.88, an open one's rails at 0.85.
			expect(boxes.some((b) => b.min.y > 0.8 && b.max.y > 0.88), `${id} top`).toBe(true);
			expect(boxes.some((b) => b.max.y - b.min.y > 0.5), `${id} side`).toBe(true);
		}
		room.dispose();
	});

	it('carves a rune on the front of every waystone', () => {
		for (const roomId of ['village', 'seal-stone', 'mushroom-ring']) {
			const { room } = build(roomId);
			expect(room.waystones).toHaveLength(1);
			const rune = room.group.getObjectByName('waystone-rune')!;
			const [carving] = shown(rune);
			expect(carving, roomId).toBeDefined();
			const size = new Box3().setFromObject(carving!);
			expect(size.max.x - size.min.x, roomId).toBeGreaterThan(0.5);
			expect(size.max.y - size.min.y, roomId).toBeGreaterThan(0.5);
			room.dispose();
		}
	});

	it('takes the goal star away while a guardian waits to be spared or slain', () => {
		let choosing = false;
		const { room } = build('guardian-glade', 'base', { env: { choosing: () => choosing } });
		room.point({ doorId: 'north' });
		room.animate(0, { x: 0, z: 0 });
		expect(room.pointer()).not.toBeNull();
		choosing = true;
		room.animate(0.1, { x: 0, z: 0 });
		expect(room.pointer()).toBeNull();
		choosing = false;
		room.animate(0.2, { x: 0, z: 0 });
		expect(room.pointer()).not.toBeNull();
		room.dispose();
	});

	describe('a changed room\'s label at its door', () => {
		const changed = { 'bridge-foot': 'garden' };
		const icon = (room: BuiltRoom) => room.group.getObjectByName('door:south')!.getObjectByName('tell-icon-anchor')!;

		it('steps aside for a cinematic, and comes back after it', () => {
			let shot = false;
			const { room } = build('ruined-bridge', 'mended', { changed, env: { inCinematic: () => shot } });
			room.animate(0, { x: 0, z: 8 });
			expect(icon(room).visible).toBe(true);
			shot = true;
			room.animate(0.1, { x: 0, z: 8 });
			expect(icon(room).visible).toBe(false);
			shot = false;
			room.animate(0.2, { x: 0, z: 8 });
			expect(icon(room).visible).toBe(true);
			room.dispose();
		});

		it('says nothing to an heir who just came from that room, until they have walked away from the door', () => {
			const { room } = build('ruined-bridge', 'mended', { changed, env: { viaDoor: 'south' } });
			room.animate(0, { x: 0, z: 11.5 });
			expect(icon(room).visible).toBe(false);
			room.animate(1, { x: 0, z: 0 });
			expect(icon(room).visible).toBe(true);
			room.animate(2, { x: 0, z: 11.5 });
			expect(icon(room).visible).toBe(true);
			room.dispose();
		});
	});
});

describe('room lights in the rooms as built', () => {
	it('leaves the shader room for the lit river windows beside every lamp the coins bought', () => {
		for (const def of Object.values(ROOMS).filter((r) => r.area === 'river'))
			for (const [id, state] of Object.entries(def.states)) for (const given of [0, 750]) expect(lightRoom(def, state, build(def.id, id).room.group, given).glows.length, `${def.id} ${id} ${given}`).toBeLessThanOrEqual(MAX_GLOWS);
	});
});

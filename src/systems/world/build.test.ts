import type { GameContext } from '@core/context';
import { EventBus } from '@core/bus';
import { Entities } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { MemoryStorage } from '@core/storage';
import { kit } from '@art/kit/index';
import * as RiverKit from '@art/kit/river/index';
import { Box3, Mesh, type Object3D, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { type BuiltRoom, buildRoom } from './build';
import { createMaterials } from './materials';
import { ROOMS } from './rooms';

const physics = await createPhysics();
const mats = createMaterials();

/** Build a room as the game does, every door unchanged. */
function build(roomId: string, stateId = 'base'): { room: BuiltRoom; ctx: GameContext } {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'build-test', 1);
	const ctx = { scene: new Scene(), camera: new PerspectiveCamera(), physics, bus, kingdom, entities: new Entities(), overlay: { querySelector: () => null } } as unknown as GameContext;
	const def = ROOMS[roomId]!;
	const room = buildRoom({ ctx, mats, smashedThisRun: new Set(), inheritedOpened: () => false, markInheritedOpened: () => {}, attackOrigin: () => null, waystoneLit: () => false, river: RiverKit }, def, def.states[stateId]!);
	return { room, ctx };
}

const shown = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverseVisible((c) => c instanceof Mesh && out.push(c));
	return out;
};

describe('buildRoom', () => {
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

	// The models are drawn in code from each block's size, so a state nobody has walked into can still throw or
	// fold a mesh into NaN: all of them, not only the base ones the e2e walks through.
	const everyState = Object.entries(ROOMS).flatMap(([id, def]) => Object.keys(def.states).map((stateId) => [id, stateId] as const));
	it.each(everyState)('builds %s:%s with every mesh a real size and every piece inside its walls', (roomId, stateId) => {
		const { room } = build(roomId, stateId);
		const { width, depth } = ROOMS[roomId]!.size;
		const meshes = shown(room.group);
		expect(meshes.length).toBeGreaterThan(0);
		const broken = meshes.filter((m) => {
			// Only the current's streaks may be empty: a short stretch between open ends has no room for one.
			if (m.name === 'kit:water:flow' && !m.geometry.getAttribute('position')?.count) return false;
			m.geometry.computeBoundingSphere();
			return !(m.geometry.boundingSphere!.radius > 0 && Number.isFinite(m.geometry.boundingSphere!.radius));
		});
		expect(broken.map((m) => `${m.parent?.name}/${m.name}`)).toEqual([]);
		// Rooms are centred on the origin. Every piece stands inside the walls, whose own centres are half a wall
		// further out, and nothing drawn (a hedge's leaves, the current behind its bank) reaches 2 m past them.
		const past = (x: number, z: number) => Math.max(Math.abs(x) - width / 2, Math.abs(z) - depth / 2);
		const strays = room.group.children.filter((c) => {
			const box = new Box3().setFromObject(c);
			const drawn = box.isEmpty() ? 0 : Math.max(past(box.min.x, box.min.z), past(box.max.x, box.max.z));
			// Written as "not within", so a NaN counts as a stray.
			return !(past(c.position.x, c.position.z) <= (c.name.startsWith('wall:') ? 0.251 : 0.001) && drawn <= 2);
		});
		expect(strays.map((c) => c.name)).toEqual([]);
		room.dispose();
	});

	it('shows no crack on a crate until it is hit, then marks its front and its lid', () => {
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
			// The lid's boards lie at 0.84 m, its battens at 0.88.
			expect(boxes.some((b) => b.min.y > 0.8 && b.max.y > 0.88), `${id} lid`).toBe(true);
			expect(boxes.some((b) => b.max.y - b.min.y > 0.5), `${id} side`).toBe(true);
		}
		room.dispose();
	});

	it('carves a rune on the front of every waystone', () => {
		for (const roomId of ['village', 'seal-stone']) {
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
});

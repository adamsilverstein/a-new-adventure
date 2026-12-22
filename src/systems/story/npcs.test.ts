import { VILLAGER_ROLES, villagerMaterial, villagerModel } from '@art/villagers/index';
import { Box3, type BufferAttribute, type Mesh, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { buildNpcView, npcHeight, npcsFor } from './npcs';
import { WITNESS_NAMES } from './content/witnesses';

/** Every room state's own witnesses, by room. */
const WITNESSES = Object.fromEntries(
	Object.values(ROOMS).flatMap((room) => Object.entries(room.states).filter(([, s]) => s.npcs?.length).map(([sid, s]) => [`${room.id}/${sid}`, { room, npcs: s.npcs!, state: s }])),
);

describe('witness spots', () => {
	it('reads witnesses from room data only', () => {
		expect(npcsFor('village', 'base').map((n) => n.role)).toEqual(['elder', 'child']);
		expect(npcsFor('forest-edge', 'base')).toEqual([]);
		expect(npcsFor('nowhere', 'base')).toEqual([]);
	});

	it('stands every witness inside its room, with lines to say', () => {
		expect(Object.keys(WITNESSES).length).toBeGreaterThan(0);
		for (const { room, npcs } of Object.values(WITNESSES)) {
			for (const npc of npcs) {
				expect(Math.abs(npc.x), `${npc.id} x`).toBeLessThan(room.size.width / 2 - 1);
				expect(Math.abs(npc.z), `${npc.id} z`).toBeLessThan(room.size.depth / 2 - 1);
				expect(WITNESS_NAMES[npc.role], npc.role).toBeDefined();
			}
		}
	});

	it('keeps every witness clear of props and blocks in its state', () => {
		for (const [stateId, { npcs, state }] of Object.entries(WITNESSES)) {
			{
				for (const npc of npcs) {
					for (const p of state.props) expect(Math.hypot(p.x - npc.x, p.z - npc.z), `${npc.id} vs ${stateId}/${p.id}`).toBeGreaterThan(1.2);
					// Water is shallow: a witness may stand in the flood.
					for (const b of state.blocks.filter((x) => x.kind !== 'water')) {
						const dx = Math.max(Math.abs(npc.x - b.x) - b.w / 2, 0);
						const dz = Math.max(Math.abs(npc.z - b.z) - b.d / 2, 0);
						expect(Math.hypot(dx, dz), `${npc.id} vs ${stateId}/${b.id}`).toBeGreaterThan(0.8);
					}
				}
			}
		}
	});

	it('builds a villager as one mesh the cutaway leaves alone, and keeps the shared model when it goes', () => {
		const view = buildNpcView({ id: 'elder', role: 'elder', x: 1, z: 2, facing: 0.5 });
		expect(view.object.position.toArray()).toEqual([1, 0, 2]);
		expect(view.object.rotation.y).toBe(0.5);
		const meshes = view.object.children as Mesh[];
		expect(meshes).toHaveLength(1);
		expect(meshes[0]!.userData.noCutaway).toBe(true);
		let freed = false;
		meshes[0]!.geometry.addEventListener('dispose', () => (freed = true));
		let materialFreed = false;
		villagerMaterial().addEventListener('dispose', () => (materialFreed = true));
		new Scene().add(view.object);
		view.frame(1);
		view.dispose();
		expect(view.object.parent).toBeNull();
		expect(freed).toBe(false);
		// Every other villager still draws with this material.
		expect(meshes[0]!.material).toBe(villagerMaterial());
		expect(materialFreed).toBe(false);
	});

	it('has a model for every witness in the rooms, as tall as the barks expect', () => {
		for (const { npcs } of Object.values(WITNESSES)) {
			for (const { role } of npcs) {
				expect(VILLAGER_ROLES).toContain(role);
				const box = new Box3().setFromBufferAttribute(villagerModel(role).getAttribute('position') as BufferAttribute);
				expect(box.min.y, role).toBeCloseTo(0, 1);
				// A hat, stick or pole may stand above the head.
				expect(box.max.y, role).toBeGreaterThan(npcHeight(role) - 0.03);
				expect(box.max.y, role).toBeLessThan(npcHeight(role) * 1.25);
			}
		}
	});

	it('gives the two woodcutters different looks', () => {
		const [a, b] = npcsFor('woodcutter-camp', 'cleared').map((n) => (buildNpcView(n).object.children[0] as Mesh).geometry);
		expect(a).toBeDefined();
		expect(b).not.toBe(a);
	});
});

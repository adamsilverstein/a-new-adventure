import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry } from 'three';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS, type NpcDef } from '../world/rooms';

/** The witnesses in a room state: room data (world/, #55 and #94) is the only source. */
export function npcsFor(roomId: RoomId, stateId: RoomStateId): NpcDef[] {
	const room = ROOMS[roomId];
	return (room?.states[stateId] ?? room?.states.base)?.npcs ?? [];
}

/** Placeholder looks per role (tunic, hat), until src/art (#51) has villagers. Unknown roles get the elder's. */
const LOOKS: Record<string, { tunic: number; hat: number; height: number }> = {
	elder: { tunic: 0x7a5c99, hat: 0xd9c7a3, height: 1.55 },
	child: { tunic: 0xd9822b, hat: 0x6b8f3a, height: 1.05 },
	shopkeeper: { tunic: 0xf2e6d0, hat: 0xb5523b, height: 1.7 },
	widow: { tunic: 0x3f5f4f, hat: 0x2e2a33, height: 1.65 },
	woodcutter: { tunic: 0x9c3b2e, hat: 0x5a4632, height: 1.8 },
	ferryman: { tunic: 0x3d5a73, hat: 0x8a7a55, height: 1.75 },
	miller: { tunic: 0xe9e2d0, hat: 0xa8896a, height: 1.65 },
	'miller-child': { tunic: 0xc9b98f, hat: 0x7a8f5a, height: 1.0 },
	'fisher-child': { tunic: 0x4f8f8a, hat: 0xd9b23a, height: 1.0 },
};

const SKIN = 0xe8b894;

/** Height of a witness's head, for placing barks above it. */
export const npcHeight = (role: string): number => (LOOKS[role] ?? LOOKS.elder!).height;

export interface NpcView {
	object: Group;
	/** Idle sway, in real seconds. */
	frame(time: number): void;
	dispose(): void;
}

/** A simple storybook villager: a tunic cone, a round head and a hat. */
export function buildNpcView(npc: NpcDef): NpcView {
	const look = LOOKS[npc.role] ?? LOOKS.elder!;
	const geometries: BufferGeometry[] = [];
	const materials: MeshStandardMaterial[] = [];
	const object = new Group();
	object.name = `npc:${npc.id}`;
	object.position.set(npc.x, 0, npc.z);
	object.rotation.y = npc.facing ?? 0;
	const body = new Group();
	object.add(body);
	const part = (geometry: BufferGeometry, colour: number, y: number): Mesh => {
		const material = new MeshStandardMaterial({ color: colour, roughness: 0.85, flatShading: true });
		geometries.push(geometry);
		materials.push(material);
		const m = new Mesh(geometry, material);
		m.position.y = y;
		m.castShadow = true;
		body.add(m);
		return m;
	};
	const h = look.height;
	const headR = h * 0.13;
	part(new ConeGeometry(h * 0.24, h * 0.72, 10), look.tunic, h * 0.36);
	part(new CylinderGeometry(h * 0.07, h * 0.07, h * 0.08, 8), SKIN, h * 0.74);
	part(new SphereGeometry(headR, 12, 10), SKIN, h * 0.74 + headR);
	part(new ConeGeometry(headR * 1.1, headR * 1.4, 10), look.hat, h * 0.74 + headR * 2.2);
	const phase = (npc.x * 7 + npc.z * 3) % (Math.PI * 2);
	return {
		object,
		frame(time) {
			body.rotation.z = Math.sin(time * 1.3 + phase) * 0.03;
			body.position.y = Math.abs(Math.sin(time * 1.3 + phase)) * 0.02;
		},
		dispose() {
			object.removeFromParent();
			for (const g of geometries) g.dispose();
			for (const m of materials) m.dispose();
		},
	};
}

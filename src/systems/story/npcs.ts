import { FOOTPRINT } from '@art/look/footprints';
import { villagerMaterial, villagerModel } from '@art/villagers/index';
import { Group, Mesh } from 'three';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS, type NpcDef } from '../world/rooms';

/** The witnesses in a room state: room data (world/, #55 and #94) is the only source. */
export function npcsFor(roomId: RoomId, stateId: RoomStateId): NpcDef[] {
	const room = ROOMS[roomId];
	return (room?.states[stateId] ?? room?.states.base)?.npcs ?? [];
}

/** Head height per role, metres, as the models in src/art/villagers stand. Unknown roles get the elder's. */
const HEIGHTS: Record<string, number> = {
	elder: 1.55,
	child: 1.05,
	shopkeeper: 1.7,
	widow: 1.65,
	woodcutter: 1.8,
	ferryman: 1.75,
	miller: 1.65,
	'miller-child': 1.0,
	'fisher-child': 1.0,
};

/** Height of a witness's head, for placing barks above it. */
export const npcHeight = (role: string): number => HEIGHTS[role] ?? HEIGHTS.elder!;

export interface NpcView {
	object: Group;
	/** Idle sway, in real seconds. */
	frame(time: number): void;
	dispose(): void;
}

/** A villager from src/art: one mesh, sharing its geometry and material with everyone of that look. */
export function buildNpcView(npc: NpcDef): NpcView {
	const object = new Group();
	object.name = `npc:${npc.id}`;
	object.userData[FOOTPRINT] = 0.5;
	object.position.set(npc.x, 0, npc.z);
	object.rotation.y = npc.facing ?? 0;
	// Two woodcutters share a camp: the second one looks different.
	const body = new Mesh(villagerModel(npc.role, npc.id.endsWith('-2')), villagerMaterial());
	body.name = `villager:${npc.role}`;
	body.castShadow = true;
	body.receiveShadow = true;
	// One mesh is big enough for camera/'s cutaway to fade; a person should stay solid.
	body.userData.noCutaway = true;
	object.add(body);
	const phase = (npc.x * 7 + npc.z * 3) % (Math.PI * 2);
	return {
		object,
		frame(time) {
			body.rotation.z = Math.sin(time * 1.3 + phase) * 0.03;
			body.position.y = Math.abs(Math.sin(time * 1.3 + phase)) * 0.02;
		},
		dispose() {
			object.removeFromParent();
		},
	};
}

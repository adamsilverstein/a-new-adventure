import { kit, lanternAt, lanternGlass, torchFlame } from '@art/kit/index';
import { airTime, FLAME, type Glow, LAMP } from '@art/look/air';
import { Color, Group, Mesh, MeshBasicMaterial } from 'three';
import { namedPiece } from './block-names';
import { doorPosition, inward } from './geometry';
import { INDOOR_ROOMS } from './indoors';
import type { RoomDef, RoomStateDef } from './rooms';

/** Brighter than white, so the glow pass picks flames and lamps out and nothing else (#573). */
const FLAME_LIGHT = new MeshBasicMaterial({ color: new Color(0xffa03c).multiplyScalar(3.2), vertexColors: true });
const LAMP_LIGHT = new MeshBasicMaterial({ color: new Color(0xffb050).multiplyScalar(3.4) });

export interface RoomLights {
	/** Lantern posts and campfire flames: only to look at, with no colliders. */
	group: Group;
	glows: Glow[];
	animate(): void;
}

/** Everything in a room that gives light: its lanterns, a lit campfire, and what the shrine, seal and torches throw. */
export function lightRoom(def: RoomDef, state: RoomStateDef): RoomLights {
	const group = new Group();
	group.name = 'room-lights';
	const glows: Glow[] = [];
	const flames: Mesh[] = [];

	for (const [i, lamp] of (state.lamps ?? []).entries()) {
		const h = 1.5;
		const post = kit.lanternPost({ h, seed: i + 1 });
		post.position.set(lamp.x, lamp.y ?? 0, lamp.z);
		post.rotation.y = lamp.facing ?? 0;
		const at = lanternAt(h);
		const glass = new Mesh(lanternGlass(), LAMP_LIGHT);
		glass.name = 'lantern-glass';
		glass.position.set(at.x, at.y, at.z);
		post.add(glass);
		group.add(post);
		const turn = lamp.facing ?? 0;
		glows.push({ x: lamp.x + Math.cos(turn) * at.x, y: (lamp.y ?? 0) + at.y, z: lamp.z - Math.sin(turn) * at.x, reach: 5, color: LAMP, strength: 1.6, flame: true });
	}

	// A camp that burnt down has nobody to feed its fire.
	if (state.tell?.kind !== 'scorched') {
		for (const b of state.blocks) {
			if (!b.id || namedPiece(b.id) !== 'campfire') continue;
			for (const [x, z, s] of [[0, 0, 1.5], [0.17, 0.1, 1], [-0.16, 0.08, 1.1]] as const) {
				const flame = new Mesh(torchFlame(), FLAME_LIGHT);
				flame.name = 'campfire-flame';
				flame.position.set(b.x + x, 0.12, b.z + z);
				flame.scale.setScalar(s);
				flame.userData.size = s;
				flames.push(flame);
				group.add(flame);
			}
			glows.push({ x: b.x, y: 0.75, z: b.z, reach: 7.5, color: FLAME, strength: 2.6, flame: true, embers: true });
		}
	}

	for (const p of state.props) {
		if (p.kind === 'shrine') glows.push({ x: p.x, y: 1.4, z: p.z, reach: 4, color: 0xffd080, strength: 0.9, flame: false });
		else if (p.kind === 'seal-stone') glows.push({ x: p.x, y: 1.5, z: p.z + 0.4, reach: 4.5, color: 0x58d8c0, strength: 0.9, flame: false });
	}

	if (INDOOR_ROOMS.has(def.id)) {
		for (const door of def.doors) {
			const at = doorPosition(def, door);
			const n = inward(door.side);
			glows.push({ x: at.x + n.x * 0.3, y: 1.7, z: at.z + n.z * 0.3, reach: 6, color: FLAME, strength: 1.7, flame: true });
		}
	}

	return {
		group,
		glows,
		animate() {
			const t = airTime();
			flames.forEach((f, i) => {
				const s = f.userData.size as number;
				f.scale.set(s, s * (1 + 0.14 * Math.sin(t * 8.3 + i * 2.1) + 0.08 * Math.sin(t * 13.9 + i)), s);
				f.rotation.y = i * 2.1 + Math.sin(t * 3.1 + i) * 0.4;
			});
		},
	};
}

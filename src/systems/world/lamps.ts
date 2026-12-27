import { type HouseLights, kit, lanternAt, lanternGlass, torchFlame } from '@art/kit/index';
import { ATMOSPHERE } from '@art/look/atmosphere';
import { airTime, FLAME, type Glow, LAMP } from '@art/look/air';
import { AdditiveBlending, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { nextProject, projectStep } from '@core/village';
import { namedPiece } from './block-names';
import { doorPosition, inward } from './geometry';
import { INDOOR_ROOMS } from './indoors';
import { PATH_POSTS, riverLamps, START_ROOM, type RoomDef, type RoomStateDef } from './rooms';

/** Brighter than white, so the glow pass picks flames and lamps out and nothing else (#573). */
const FLAME_LIGHT = new MeshBasicMaterial({ color: new Color(0xffa03c).multiplyScalar(3.2), vertexColors: true });
const LAMP_LIGHT = new MeshBasicMaterial({ color: new Color(0xffb050).multiplyScalar(3.4) });

/** Lamplight on the ground, where the quality step has no painted light to throw it. */
const POOL_LIGHT = new MeshBasicMaterial({ color: 0xff9a40, vertexColors: true, transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, fog: false });
const POOL_R = 2.2;
const POOL = new RingGeometry(0, POOL_R, 20, 6).rotateX(-Math.PI / 2);
const poolAt = POOL.getAttribute('position');
POOL.setAttribute('color', new Float32BufferAttribute(Array.from({ length: poolAt.count }, (_, i) => (1 - Math.hypot(poolAt.getX(i), poolAt.getZ(i)) / POOL_R) ** 2).flatMap((v) => [v, v, v]), 3));
POOL.userData.shared = true;

/** Behind the panes, softer than a flame so the glazing still shows. */
const WINDOW_LIGHT = new MeshBasicMaterial({ color: new Color(0xffa040).multiplyScalar(1.7) });
const PANE = new PlaneGeometry(0.66, 0.7);
PANE.userData.shared = true;
/** Redder than a post's lamp: it hangs on a pale wall, where white is lost. */
const DOOR_LIGHT = new MeshBasicMaterial({ color: new Color(0xff7a18).multiplyScalar(1.4) });
const HOUSE_LANTERN = new CylinderGeometry(0.104, 0.132, 0.31, 4);
HOUSE_LANTERN.userData.shared = true;

/** The family house's lit windows and the lantern by its door, once it is mended (#618, #700). `lit` of them, the lantern last. */
export function homeLights({ windows, lantern }: HouseLights, lit = windows.length + 1): Group {
	const group = new Group();
	group.name = 'home-lights';
	for (const at of windows.slice(0, lit)) {
		const pane = new Mesh(PANE, WINDOW_LIGHT);
		pane.position.set(...at);
		group.add(pane);
	}
	if (lit <= windows.length) return group;
	const lamp = new Mesh(HOUSE_LANTERN, DOOR_LIGHT);
	lamp.rotation.y = Math.PI / 4;
	lamp.position.set(...lantern);
	group.add(lamp);
	return group;
}

export interface RoomLights {
	/** Lantern posts and campfire flames: only to look at, with no colliders. */
	group: Group;
	glows: Glow[];
	animate(): void;
}

/** Everything in a room that gives light: its lanterns, a lit campfire, and what the shrine, seal and torches throw. */
export function lightRoom(def: RoomDef, state: RoomStateDef, given = 0): RoomLights {
	const group = new Group();
	group.name = 'room-lights';
	const glows: Glow[] = [];
	const flames: Mesh[] = [];
	const pools: Mesh[] = [];

	const posts = def.id === START_ROOM && nextProject(given)?.id !== 'house' ? PATH_POSTS : [];
	const dark = posts.length - projectStep(given, 'lamps');
	for (const [i, lamp] of [...(state.lamps ?? []), ...posts, ...riverLamps(def, state, given)].entries()) {
		const h = 1.5;
		const post = kit.lanternPost({ h, seed: i + 1 });
		post.position.set(lamp.x, lamp.y ?? 0, lamp.z);
		post.rotation.y = lamp.facing ?? 0;
		group.add(post);
		if (posts.includes(lamp) && posts.indexOf(lamp) >= posts.length - dark) continue;
		const at = lanternAt(h);
		const glass = new Mesh(lanternGlass(), LAMP_LIGHT);
		glass.name = 'lantern-glass';
		glass.position.set(at.x, at.y, at.z);
		post.add(glass);
		const pool = new Mesh(POOL, POOL_LIGHT);
		pool.position.set(lamp.x + Math.cos(lamp.facing ?? 0) * at.x, (lamp.y ?? 0) + 0.05, lamp.z - Math.sin(lamp.facing ?? 0) * at.x);
		pools.push(pool);
		group.add(pool);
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
			glows.push({ x: b.x, y: 0.75, z: b.z, reach: 7.5, color: FLAME, strength: 2.6, flame: true });
		}
	}

	for (const p of state.props) {
		if (p.kind === 'shrine') glows.push({ x: p.x, y: 1.4, z: p.z, reach: 4, color: 0xffd080, strength: 0.9, flame: false });
		else if (p.kind === 'house' && projectStep(given, 'house') === 3) {
			// By the lantern and the door, and before the windows left of it.
			glows.push({ x: p.x + 1.5, y: 0.8, z: p.z + 4.1, reach: 3.8, color: LAMP, strength: 2.8, flame: true });
			glows.push({ x: p.x - 2.3, y: 1.6, z: p.z + 3.8, reach: 5, color: LAMP, strength: 1.3, flame: true });
		} else if (p.kind === 'seal-stone') glows.push({ x: p.x, y: 1.5, z: p.z + 0.4, reach: 4.5, color: 0x58d8c0, strength: 0.9, flame: false });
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
			for (const pool of pools) pool.visible = ATMOSPHERE.atmPost.value === 0;
			flames.forEach((f, i) => {
				const s = f.userData.size as number;
				f.scale.set(s, s * (1 + 0.14 * Math.sin(t * 8.3 + i * 2.1) + 0.08 * Math.sin(t * 13.9 + i)), s);
				f.rotation.y = i * 2.1 + Math.sin(t * 3.1 + i) * 0.4;
			});
		},
	};
}

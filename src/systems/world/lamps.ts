import { type HouseLights, kit, lanternAt, lanternGlass, torchFlame } from '@art/kit/index';
import type { Pane } from '@art/kit/buildings/shapes';
import { ATMOSPHERE } from '@art/look/atmosphere';
import { airTime, FLAME, type Glow, LAMP } from '@art/look/air';
import { AdditiveBlending, Color, CylinderGeometry, Float32BufferAttribute, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, RingGeometry, Vector3 } from 'three';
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
const HOME_PANE = new PlaneGeometry(0.66, 0.7);
HOME_PANE.userData.shared = true;
/** Redder than a post's lamp: it hangs on a pale wall, where white is lost. */
const DOOR_LIGHT = new MeshBasicMaterial({ color: new Color(0xff7a18).multiplyScalar(1.4) });
const HOUSE_LANTERN = new CylinderGeometry(0.104, 0.132, 0.31, 4);
HOUSE_LANTERN.userData.shared = true;

/** The family house's lit windows and the lantern by its door, once it is mended (#618, #700). `lit` of them, the lantern last. */
export function homeLights({ windows, lantern }: HouseLights, lit = windows.length + 1): Group {
	const group = new Group();
	group.name = 'home-lights';
	for (const at of windows.slice(0, lit)) {
		const pane = new Mesh(HOME_PANE, WINDOW_LIGHT);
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

/** A lit room behind a window: warm, and well under a flame. */
const PANE = new PlaneGeometry();
PANE.userData.shared = true;
const PANE_LIGHT = new MeshBasicMaterial({ color: new Color(0xff9a3a).multiplyScalar(1.7) });

let warmed = false;
/** A lit window at no size, drawn once in the first room of a visit: its shader is ready before the first moonlit heir (#804). */
function warmUp(): Mesh {
	const mesh = new Mesh(PANE, PANE_LIGHT);
	mesh.scale.setScalar(0);
	mesh.frustumCulled = false;
	mesh.userData.noCutaway = true;
	mesh.onAfterRender = () => {
		warmed = true;
		mesh.visible = false;
	};
	return mesh;
}

export interface RoomLights {
	/** Lantern posts and campfire flames: only to look at, with no colliders. */
	group: Group;
	glows: Glow[];
	animate(): void;
}

/** Everything in a room that gives light: its lanterns, lit windows by the river, a lit campfire, and what the shrine, seal and torches throw. `built` is the room as drawn, for its windows; `fires` are the cold fire rings an heir has lit, by block id; by `night` the village's windows are lit too. */
export function lightRoom(def: RoomDef, state: RoomStateDef, built?: Object3D, given = 0, fires: ReadonlySet<string> = new Set(), night = false): RoomLights {
	const group = new Group();
	group.name = 'room-lights';
	const glows: Glow[] = [];
	const flames: Mesh[] = [];
	const windows: { glass: Mesh; wall: Mesh }[] = [];
	const pools: Mesh[] = [];
	if (!warmed) group.add(warmUp());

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
		glows.push({ x: lamp.x + Math.cos(turn) * at.x, y: (lamp.y ?? 0) + at.y, z: lamp.z - Math.sin(turn) * at.x, reach: 5, color: LAMP, strength: lamp.strength ?? 1.6, flame: true });
	}

	// Dusk falls at the river, so whoever lives there has a lamp lit, until fire or flood drives them out. In the village they are lit by night (#804).
	if (built && (def.area === 'river' || (def.area === 'village' && night)) && state.tell?.kind !== 'scorched' && state.tell?.kind !== 'flooded') {
		built.updateMatrixWorld(true);
		built.traverse((o) => {
			const panes = o.userData.panes as Pane[] | undefined;
			if (!panes?.length) return;
			// The finished family house has its own lights, below.
			if (o.name === 'kit:house' && projectStep(given, 'house') === 3) return;
			const wall = o.children.find((c): c is Mesh => c instanceof Mesh)!;
			// One light for each wall with windows, a step out and low, where it falls on the ground and not on the eaves.
			const walls = new Map<number, Pane[]>();
			for (const p of panes) walls.set(p.yaw ?? 0, [...(walls.get(p.yaw ?? 0) ?? []), p]);
			for (const [yaw, row] of walls) {
				const at = new Vector3(Math.sin(yaw) * (def.area === 'village' ? 1.3 : 0.9), def.area === 'village' ? -1 : -0.7, Math.cos(yaw) * (def.area === 'village' ? 1.3 : 0.9));
				for (const p of row) at.addScaledVector(new Vector3(p.x, p.y, p.z), 1 / row.length);
				o.localToWorld(at);
				glows.push({ x: at.x, y: at.y, z: at.z, reach: def.area === 'village' ? 7 : 5.5, color: LAMP, strength: def.area === 'village' ? 2.6 : 1.5, flame: true });
			}
			for (const p of panes) {
				const glass = new Mesh(PANE, PANE_LIGHT);
				glass.name = 'lit-window';
				glass.userData.noCutaway = true;
				glass.applyMatrix4(o.matrixWorld.clone().multiply(new Matrix4().makeRotationY(p.yaw ?? 0).setPosition(p.x, p.y, p.z).scale(new Vector3(p.w, p.h, 1))));
				group.add(glass);
				windows.push({ glass, wall });
			}
		});
	}

	// A camp that burnt down has nobody to feed its fire.
	if (state.tell?.kind !== 'scorched') {
		for (const b of state.blocks) {
			if (!b.id || (namedPiece(b.id) !== 'campfire' && !fires.has(b.id))) continue;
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
		} else if (p.kind === 'house' && night) glows.push({ x: p.x + 1.5, y: 0.8, z: p.z + 4.1, reach: 3.8, color: LAMP, strength: 2.4, flame: true });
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
			// A wall faded to show the heir behind it takes its lit windows with it.
			for (const { glass, wall } of windows) glass.visible = !(wall.material as Material).transparent;
			for (const pool of pools) pool.visible = ATMOSPHERE.atmPost.value === 0;
			flames.forEach((f, i) => {
				const s = f.userData.size as number;
				f.scale.set(s, s * (1 + 0.14 * Math.sin(t * 8.3 + i * 2.1) + 0.08 * Math.sin(t * 13.9 + i)), s);
				f.rotation.y = i * 2.1 + Math.sin(t * 3.1 + i) * 0.4;
			});
		},
	};
}

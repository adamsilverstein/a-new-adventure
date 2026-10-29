import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameContext } from '@core/context';
import { groups, Layer } from '@core/physics';
import { t as tr } from '@core/strings';
import type { RoomId } from '@core/types';
import type {
	MeshStandardMaterial} from 'three';
import {
	BoxGeometry,
	type BufferGeometry,
	ConeGeometry,
	CylinderGeometry,
	Group,
	IcosahedronGeometry,
	type Material,
	Mesh,
	type Object3D,
	PlaneGeometry,
	Sprite,
} from 'three';
import {
	doorPosition,
	doorWidth,
	inward,
	type Rect,
	spanRect,
	subtractRects,
	WALL_HEIGHT,
	WALL_THICKNESS,
	wallSpans,
	yRotation,
} from './geometry';
import type { WorldMaterials } from './materials';
import { doorBlocked, ROOMS, type BlockDef, type DoorDef, type DoorTell, type PropDef, type RoomDef, type RoomStateDef, type WallSide } from './rooms';
import { buildTell, captionSprite, tellIcon, type Animator } from './tells';

/** What the system needs from the shared world while building a room. */
export interface BuildEnv {
	ctx: GameContext;
	mats: WorldMaterials;
	/** `roomId:propId` of pots, crates and barrels smashed this run; they come back next run. */
	smashedThisRun: Set<string>;
	inheritedOpened(): boolean;
	markInheritedOpened(): void;
}

export interface DoorVisual {
	def: DoorDef;
	blocked: boolean;
	tell: string | null;
}

export interface BuiltRoom {
	group: Group;
	doors: DoorVisual[];
	gaps: Rect[];
	/** Door ids the village signpost points at (doors into changed rooms). */
	tellBoard: string[];
	/** Live breakable ids in this room. */
	breakables(): string[];
	animate(t: number, player: { x: number; z: number } | null): void;
	dispose(): void;
}

type CutawaySide = WallSide | 'interior';

const SIDE_YAW: Record<WallSide, number> = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 };
const BREAKABLE_HEALTH: Record<string, number> = { pot: 1, crate: 2, barrel: 2, 'cracked-wall': 3, bramble: 1, 'rotten-log': 3 };

/** Cracked wall, face-local (x along the wall, y up): the crack every heir sees, and the branches hits open. */
const CRACK_MAIN: [number, number][] = [
	[-0.1, 2.5],
	[0.15, 2.05],
	[-0.15, 1.6],
	[0.25, 1.1],
	[0.05, 0.6],
	[0.3, 0.1],
];
const CRACK_BRANCHES: [number, number][][] = [
	[
		[-0.15, 1.6],
		[-0.65, 1.35],
		[-1.15, 1.5],
	],
	[
		[0.15, 2.05],
		[0.65, 2.25],
		[1.2, 1.9],
	],
	[
		[0.25, 1.1],
		[0.85, 0.8],
	],
];
/** x, y, width, height, tilt. */
const LOOSE_STONES: [number, number, number, number, number][] = [
	[-0.85, 1.95, 0.5, 0.3, 0.12],
	[0.85, 1.35, 0.45, 0.28, -0.18],
	[-0.55, 0.65, 0.5, 0.3, -0.08],
	[1.05, 0.45, 0.4, 0.26, 0.2],
];

/** Build one room state into the scene: meshes, static colliders, breakables, chests, doors and tells. */
export function buildRoom(env: BuildEnv, def: RoomDef, state: RoomStateDef): BuiltRoom {
	const { ctx, mats } = env;
	const { rapier, world } = ctx.physics;
	const roomId: RoomId = def.id;
	const group = new Group();
	group.name = `room:${roomId}`;
	const colliders = new Set<RAPIER.Collider>();
	const ownedMaterials: Material[] = [];
	const unregister: (() => void)[] = [];
	const animators: Animator[] = [];
	const doorAnimators: ((player: { x: number; z: number } | null) => void)[] = [];
	const liveBreakables = new Set<string>();
	let now = 0;
	const record = ctx.kingdom.room(roomId);

	const mesh = (geo: BufferGeometry, mat: Material, parent: Group = group): Mesh => {
		const m = new Mesh(geo, mat);
		m.castShadow = m.receiveShadow = true;
		parent.add(m);
		return m;
	};

	/** A crack drawn as dark segments along `points` on the face at `z`. */
	const crackPath = (parent: Group, points: [number, number][], z: number, width: number, visible = true): Group => {
		const path = new Group();
		path.visible = visible;
		parent.add(path);
		for (let i = 1; i < points.length; i++) {
			const [x0, y0] = points[i - 1]!;
			const [x1, y1] = points[i]!;
			const seg = mesh(new BoxGeometry(width, Math.hypot(x1 - x0, y1 - y0) + width, 0.04), mats.crack, path);
			seg.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
			seg.rotation.z = Math.atan2(x0 - x1, y1 - y0);
		}
		return path;
	};

	/** Fixed collider. `rotation` about Y in radians. */
	const collider = (desc: RAPIER.ColliderDesc, layer: number, x: number, y: number, z: number, rotation = 0): RAPIER.Collider => {
		desc.setTranslation(x, y, z).setRotation(yRotation(rotation)).setCollisionGroups(groups(layer, 0xffff));
		const c = world.createCollider(desc);
		colliders.add(c);
		return c;
	};
	const removeCollider = (c: RAPIER.Collider) => {
		if (!colliders.delete(c)) return;
		world.removeCollider(c, false);
	};

	/** Solid box resting on the floor. Tall ones get their own material and a cutaway tag for camera/. */
	const solidBox = (r: Rect, h: number, mat: MeshStandardMaterial, cutaway: CutawaySide | null, y0 = 0): Mesh => {
		const own = cutaway && h > 1.5 ? mat.clone() : mat;
		if (own !== mat) ownedMaterials.push(own);
		const m = mesh(new BoxGeometry(r.w, h, r.d), own);
		m.position.set(r.x, y0 + h / 2, r.z);
		if (cutaway && h > 1.5) m.userData.cutaway = { side: cutaway };
		collider(rapier.ColliderDesc.cuboid(r.w / 2, h / 2, r.d / 2), Layer.static, r.x, y0 + h / 2, r.z);
		return m;
	};

	// Floor, with real holes where the state has gaps.
	const { width, depth } = def.size;
	const gaps: Rect[] = state.blocks.filter((b) => b.kind === 'gap');
	const slab = 0.5;
	for (const r of subtractRects({ x: 0, z: 0, w: width, d: depth }, gaps)) {
		const m = mesh(new BoxGeometry(r.w, slab, r.d), mats.floor);
		m.position.set(r.x, -slab / 2, r.z);
		m.castShadow = false;
		m.userData.noCutaway = true;
		collider(rapier.ColliderDesc.cuboid(r.w / 2, slab / 2, r.d / 2), Layer.static, r.x, -slab / 2, r.z);
	}
	// The pit is a dark fill just under the floor. A deeper one pokes out below the low south wall in perspective.
	for (const g of gaps) {
		const pit = mesh(new BoxGeometry(g.w, slab, g.d), mats.pit);
		pit.position.set(g.x, -slab / 2 - 0.08, g.z);
		pit.castShadow = false;
		pit.name = 'pit';
		pit.userData.noCutaway = true;
	}

	// Boundary walls with door openings cut out.
	for (const side of ['north', 'south', 'east', 'west'] as const) {
		for (const span of wallSpans(def, side)) {
			solidBox(spanRect(def, side, span), WALL_HEIGHT[side], mats.wall, side).name = `wall:${side}`;
		}
	}

	// Static blocks.
	for (const block of state.blocks) {
		switch (block.kind) {
			case 'gap':
				break;
			case 'water': {
				const water = mesh(new PlaneGeometry(block.w, block.d), mats.water);
				water.rotation.x = -Math.PI / 2;
				water.position.set(block.x, 0.04, block.z);
				water.castShadow = false;
				water.name = 'water';
				water.userData.noCutaway = true;
				animators.push((t) => (water.position.y = 0.04 + Math.sin(t * 1.5) * 0.015));
				break;
			}
			case 'wall':
			case 'pillar':
				if (block.id === 'well') buildWell(block);
				else solidBox(block, block.h ?? 3, mats.wall, 'interior').name = `block:${block.id ?? block.kind}`;
				break;
			case 'platform':
				solidBox(block, block.h ?? 0.6, mats.trim, 'interior').name = `block:${block.id ?? block.kind}`;
				break;
			case 'rubble':
				solidBox(block, block.h ?? 0.6, mats.rubble, 'interior').name = `block:${block.id ?? block.kind}`;
				break;
			case 'tree':
				solidBox(block, block.h ?? 3, mats.tree, 'interior').name = `block:${block.id ?? block.kind}`;
				break;
		}
	}

	const boardArms: { door: DoorDef; tell: DoorTell }[] = [];
	const doors = def.doors.map((door) => buildDoor(door));
	if (def.tellBoard && boardArms.length) buildTellBoard(def.tellBoard, boardArms);
	const cleared = new Set(record.cleared);
	for (const prop of state.props) buildProp(prop);
	ctx.scene.add(group);

	function buildDoor(door: DoorDef): DoorVisual {
		const p = doorPosition(def, door);
		const n = inward(door.side);
		const w = doorWidth(door);
		const target = ROOMS[door.to];
		const local = new Group();
		local.name = `door:${door.id}`;
		local.position.set(p.x, 0, p.z);
		local.rotation.y = SIDE_YAW[door.side];
		group.add(local);

		// South doors sit in the low camera-side wall, so they are low gates.
		const low = door.side === 'south';
		const postH = low ? 1 : 2.6;
		for (const sx of [-1, 1]) {
			const post = mesh(new BoxGeometry(0.3, postH, WALL_THICKNESS + 0.1), mats.doorFrame, local);
			post.position.set(sx * (w / 2 + 0.15), postH / 2, -WALL_THICKNESS / 2);
			if (!low) post.userData.cutaway = { side: door.side };
		}
		if (!low) {
			const lintel = mesh(new BoxGeometry(w + 0.6, 0.3, WALL_THICKNESS + 0.1), mats.doorFrame, local);
			lintel.position.set(0, postH + 0.15, -WALL_THICKNESS / 2);
			lintel.userData.cutaway = { side: door.side };
		}

		if (def.area === 'village' && target?.area === 'forest') buildForestGate(local, w, door.side);

		// Threshold floor and a backstop just outside, so the opening never leads into the void.
		const out = WALL_THICKNESS + 0.6;
		const sill = { x: p.x - (n.x * out) / 2, z: p.z - (n.z * out) / 2 };
		const along = door.side === 'north' || door.side === 'south';
		const sillMesh = mesh(new BoxGeometry(along ? w : out, slab, along ? out : w), mats.floor);
		sillMesh.position.set(sill.x, -slab / 2, sill.z);
		sillMesh.userData.noCutaway = true;
		collider(rapier.ColliderDesc.cuboid((along ? w : out) / 2, slab / 2, (along ? out : w) / 2), Layer.static, sill.x, -slab / 2, sill.z);
		const back = { x: p.x - n.x * (out + 0.25), z: p.z - n.z * (out + 0.25) };
		collider(rapier.ColliderDesc.cuboid(along ? w / 2 : 0.25, 1.5, along ? 0.25 : w / 2), Layer.static, back.x, 1.5, back.z);

		// Leaf hinged on the left post; swings away as the heir comes near.
		const hinge = new Group();
		hinge.position.set(-w / 2, 0, -WALL_THICKNESS / 2);
		local.add(hinge);
		const leafH = low ? 0.9 : 2.3;
		const leaf = mesh(new BoxGeometry(w, leafH, 0.12), mats.door, hinge);
		leaf.position.set(w / 2, leafH / 2, 0);
		if (!low) leaf.userData.cutaway = { side: door.side };
		let swing = 0;
		let nearDoor = Infinity;

		const blocked = doorBlocked(ROOMS, roomId, record.stateId, door.id, ctx.kingdom.room(door.to).stateId);
		if (blocked) {
			for (const rz of [0.5, -0.5]) {
				const plank = mesh(new BoxGeometry(w + 0.5, 0.22, 0.12), mats.barricade, local);
				plank.position.set(0, 1.1, 0.15);
				plank.rotation.z = rz;
			}
			collider(rapier.ColliderDesc.cuboid(along ? w / 2 : 0.2, 1.5, along ? 0.2 : w / 2), Layer.static, p.x, 1.5, p.z);
		}

		// Tell for the room behind this door.
		let tellKind: string | null = null;
		if (target) {
			const behind = ctx.kingdom.room(door.to);
			const tell = target.states[behind.stateId]?.tell;
			if (behind.stateId !== 'base' && tell) {
				tellKind = tell.kind;
				boardArms.push({ door, tell });
				const fresh = behind.changedInGeneration === ctx.kingdom.get().generation && behind.changedInGeneration > 0;
				const visual = buildTell(tell, mats, fresh, door.side);
				local.add(visual.group);
				const caption = visual.group.getObjectByName('tell-caption');
				animators.push((t) => {
					visual.animate(t);
					if (caption) caption.visible = nearDoor < 6;
				});
			}
		}

		doorAnimators.push((player) => {
			nearDoor = player ? Math.hypot(player.x - p.x, player.z - p.z) : Infinity;
			const open = !blocked && nearDoor < 3 ? 1 : 0;
			swing += (open - swing) * 0.25;
			hinge.rotation.y = swing * 1.4;
		});
		return { def: door, blocked, tell: tellKind };
	}

	/** A timber arch with leaves on top, so the way into the forest reads from across the room. */
	function buildForestGate(local: Group, w: number, side: WallSide): void {
		const gate = new Group();
		gate.name = 'forest-gate';
		// Stood just inside the wall, so its top stays on screen behind a north door.
		gate.position.z = 0.5;
		local.add(gate);
		const postH = 3.3;
		for (const sx of [-1, 1]) {
			const post = mesh(new BoxGeometry(0.4, postH, 0.4), mats.bark, gate);
			post.position.set(sx * (w / 2 + 0.55), postH / 2, -WALL_THICKNESS / 2);
			post.userData.cutaway = { side };
			const tuft = mesh(new IcosahedronGeometry(0.7, 0), mats.leaf, gate);
			tuft.position.set(sx * (w / 2 + 0.55), postH + 0.3, -WALL_THICKNESS / 2);
			tuft.userData.cutaway = { side };
		}
		const beam = mesh(new BoxGeometry(w + 2, 0.35, 0.5), mats.bark, gate);
		beam.position.set(0, postH - 0.2, -WALL_THICKNESS / 2);
		beam.userData.cutaway = { side };
		const crown = mesh(new IcosahedronGeometry(0.9, 0), mats.leaf, gate);
		crown.position.set(0, postH + 0.4, -WALL_THICKNESS / 2);
		crown.scale.set(1.6, 0.8, 0.8);
		crown.userData.cutaway = { side };
	}

	/** Round stone well with a little roof and a bucket on its rope: a landmark the eye finds at once. */
	function buildWell(block: BlockDef): void {
		const h = block.h ?? 1;
		const r = Math.min(block.w, block.d) / 2;
		const well = new Group();
		well.name = 'block:well';
		well.position.set(block.x, 0, block.z);
		group.add(well);
		mesh(new CylinderGeometry(r, r * 1.05, h, 16), mats.wall, well).position.y = h / 2;
		const water = mesh(new CylinderGeometry(r * 0.75, r * 0.75, 0.05, 16), mats.water, well);
		water.position.y = h - 0.15;
		water.castShadow = false;
		const postH = 2.4;
		for (const sx of [-1, 1]) mesh(new BoxGeometry(0.16, postH, 0.16), mats.bark, well).position.set(sx * r * 0.9, postH / 2, 0);
		const bar = mesh(new CylinderGeometry(0.06, 0.06, r * 1.8, 6), mats.bark, well);
		bar.rotation.z = Math.PI / 2;
		bar.position.y = postH - 0.5;
		const roof = mesh(new ConeGeometry(r * 1.2, 0.8, 4), mats.roof, well);
		roof.rotation.y = Math.PI / 4;
		roof.position.y = postH + 0.35;
		roof.userData.cutaway = { side: 'interior' };
		mesh(new CylinderGeometry(0.16, 0.13, 0.25, 8), mats.barrel, well).position.set(0, postH - 1.1, 0);
		collider(rapier.ColliderDesc.cuboid(block.w / 2, h / 2, block.d / 2), Layer.static, block.x, h / 2, block.z);
	}

	/** Signpost with an arm per changed room, each pointing at its door and carrying that tell's icon. */
	function buildTellBoard(at: { x: number; z: number }, arms: { door: DoorDef; tell: DoorTell }[]): void {
		const board = new Group();
		board.name = 'tell-board';
		board.position.set(at.x, 0, at.z);
		group.add(board);
		const postH = 1.4 + arms.length * 0.5;
		mesh(new CylinderGeometry(0.08, 0.1, postH, 8), mats.doorFrame, board).position.y = postH / 2;
		collider(rapier.ColliderDesc.cylinder(postH / 2, 0.12), Layer.static, at.x, postH / 2, at.z);
		arms.forEach(({ door, tell }, i) => {
			const target = doorPosition(def, door);
			const yaw = Math.atan2(target.x - at.x, target.z - at.z);
			const arm = new Group();
			arm.name = `tell-arm:${door.id}`;
			arm.position.y = postH - 0.25 - i * 0.5;
			arm.rotation.y = yaw;
			board.add(arm);
			// Plank pointing along +z (towards the door), with an arrow tip.
			mesh(new BoxGeometry(0.12, 0.28, 1.3), mats.barricade, arm).position.z = 0.65;
			const tip = mesh(new ConeGeometry(0.22, 0.35, 3), mats.barricade, arm);
			tip.rotation.x = Math.PI / 2;
			tip.position.z = 1.45;
			const icon = tellIcon(tell.kind, mats);
			icon.group.scale.setScalar(0.8);
			icon.group.position.set(0, 0.45, 1.25);
			arm.add(icon.group);
			animators.push(icon.animate);
			// Caption past the arrow's tip, in the direction it points, so captions never cover each other or the icons.
			const caption = captionSprite(tr(tell.label));
			if (caption) {
				caption.scale.multiplyScalar(0.8);
				caption.position.set(Math.sin(yaw) * 2.6, arm.position.y + 0.2, Math.cos(yaw) * 2.6);
				board.add(caption);
			}
		});
	}

	function buildProp(prop: PropDef): void {
		switch (prop.kind) {
			case 'pot':
			case 'crate':
			case 'barrel':
			case 'cracked-wall':
			case 'bramble':
			case 'rotten-log':
				buildBreakable(prop);
				return;
			case 'chest':
			case 'hidden-chest':
			case 'inherited-chest':
				buildChest(prop);
				return;
			case 'bank':
				buildBank(prop);
				return;
			case 'house':
				buildHouse(prop);
				return;
			case 'shrine':
				buildShrine(prop);
				return;
			case 'stash-chest':
			case 'seal-stone':
				buildMarker(prop);
				return;
		}
	}

	function buildBreakable(prop: PropDef): void {
		const id = `${roomId}:${prop.id}`;
		const persistent = prop.kind === 'cracked-wall' || prop.kind === 'rotten-log';
		const rot = prop.rotation ?? 0;
		if (persistent ? cleared.has(prop.id) : env.smashedThisRun.has(id)) {
			if (persistent) wallRemains(prop);
			return;
		}
		const obj = new Group();
		obj.name = `breakable:${prop.id}`;
		obj.position.set(prop.x, 0, prop.z);
		obj.rotation.y = rot;
		group.add(obj);
		const cracks: Object3D[] = [];
		let c: RAPIER.Collider;
		let radius: number;
		let height: number;
		switch (prop.kind) {
			case 'pot': {
				const body = mesh(new CylinderGeometry(0.3, 0.24, 0.6, 12), mats.pot, obj);
				body.position.y = 0.3;
				const neck = mesh(new CylinderGeometry(0.17, 0.22, 0.14, 12), mats.pot, obj);
				neck.position.y = 0.67;
				c = collider(rapier.ColliderDesc.cylinder(0.37, 0.3), Layer.breakable, prop.x, 0.37, prop.z);
				radius = 0.4;
				height = 0.4;
				break;
			}
			case 'crate': {
				mesh(new BoxGeometry(0.85, 0.85, 0.85), mats.crate, obj).position.y = 0.425;
				for (const y of [0.12, 0.73]) mesh(new BoxGeometry(0.88, 0.08, 0.88), mats.band, obj).position.y = y;
				const crack = mesh(new BoxGeometry(0.05, 0.6, 0.9), mats.crack, obj);
				crack.position.set(0.1, 0.45, 0);
				crack.rotation.x = 0.4;
				crack.visible = false;
				cracks.push(crack);
				c = collider(rapier.ColliderDesc.cuboid(0.425, 0.425, 0.425), Layer.breakable, prop.x, 0.425, prop.z, rot);
				radius = 0.5;
				height = 0.45;
				break;
			}
			case 'barrel': {
				mesh(new CylinderGeometry(0.36, 0.36, 0.95, 14), mats.barrel, obj).position.y = 0.475;
				for (const y of [0.18, 0.77]) mesh(new CylinderGeometry(0.38, 0.38, 0.06, 14), mats.band, obj).position.y = y;
				const crack = mesh(new BoxGeometry(0.05, 0.5, 0.05), mats.crack, obj);
				crack.position.set(0, 0.5, 0.36);
				crack.visible = false;
				cracks.push(crack);
				c = collider(rapier.ColliderDesc.cylinder(0.475, 0.36), Layer.breakable, prop.x, 0.475, prop.z);
				radius = 0.45;
				height = 0.5;
				break;
			}
			case 'bramble': {
				// Greybox thorn bush: a squat clump with a few spikes.
				mesh(new CylinderGeometry(0.38, 0.48, 0.7, 7), mats.bramble, obj).position.y = 0.35;
				for (const [x, z, rz] of [
					[0.3, 0, -0.6],
					[-0.3, 0.1, 0.6],
					[0, -0.3, 0],
				] as const) {
					const spike = mesh(new ConeGeometry(0.08, 0.5, 4), mats.bramble, obj);
					spike.position.set(x, 0.8, z);
					spike.rotation.z = rz;
				}
				c = collider(rapier.ColliderDesc.cylinder(0.4, 0.45), Layer.breakable, prop.x, 0.4, prop.z);
				radius = 0.5;
				height = 0.4;
				break;
			}
			case 'rotten-log': {
				// Greybox rotten trunk: low enough to show what's behind it, cracks spreading as it's hit.
				mesh(new BoxGeometry(3, 1.1, 0.7), mats.rottenLog, obj).position.y = 0.55;
				for (const [x, rz] of [
					[-0.8, 0.5],
					[0.2, -0.6],
					[0.9, 0.3],
				] as const) {
					for (const face of [-1, 1]) {
						const crack = mesh(new BoxGeometry(0.12, 0.8, 0.03), mats.crack, obj);
						crack.position.set(x, 0.55, face * 0.36);
						crack.rotation.z = rz;
						crack.visible = x < 0;
						cracks.push(crack);
					}
				}
				c = collider(rapier.ColliderDesc.cuboid(1.5, 0.55, 0.35), Layer.breakable, prop.x, 0.55, prop.z, rot);
				radius = 1.5;
				height = 0.6;
				break;
			}
			default: {
				// Cracked wall: a section of masonry, lighter than the wall round it, split by a deep
				// crack, with stones working loose from its face and top and grit at its foot.
				const wallMat = mats.crackedWall.clone();
				ownedMaterials.push(wallMat);
				// A little lower than the wall either side, so the weak spot shows in silhouette.
				const slabMesh = mesh(new BoxGeometry(3, 2.5, 0.6), wallMat, obj);
				slabMesh.position.y = 1.25;
				slabMesh.userData.cutaway = { side: 'interior' };
				for (const face of [-1, 1]) {
					const z = face * 0.31;
					crackPath(obj, CRACK_MAIN, z, 0.13);
					// A stone already fallen out leaves a dark hole; others jut proud of the face.
					mesh(new BoxGeometry(0.42, 0.26, 0.04), mats.crack, obj).position.set(0.62, 2.05, z);
					for (const [x, y, w, h, rz] of LOOSE_STONES) {
						const stone = mesh(new BoxGeometry(w, h, 0.16), mats.wall, obj);
						stone.position.set(x, y, face * 0.36);
						stone.rotation.z = rz;
					}
				}
				// The main crack is there from the start; each hit opens the next branch off it, on both faces.
				for (const branch of CRACK_BRANCHES) for (const face of [-1, 1]) cracks.push(crackPath(obj, branch, face * 0.31, 0.09, false));
				// Top course askew, so the outline is broken against the wall behind.
				for (const [x, rz, s] of [
					[-0.95, 0.25, 0.5],
					[-0.2, -0.12, 0.42],
					[0.9, 0.35, 0.36],
				] as const) {
					const top = mesh(new BoxGeometry(s, s * 0.55, 0.5), mats.crackedWall, obj);
					top.position.set(x, 2.5 + s * 0.2, 0);
					top.rotation.z = rz;
				}
				for (const [x, z] of [
					[-0.9, 0.6],
					[0.4, -0.65],
					[1.1, 0.6],
					[-0.2, 0.7],
					[0.6, 0.85],
				] as const) {
					mesh(new BoxGeometry(0.35, 0.18, 0.3), mats.rubble, obj).position.set(x, 0.09, z);
				}
				c = collider(rapier.ColliderDesc.cuboid(1.5, 1.25, 0.3), Layer.breakable, prop.x, 1.25, prop.z, rot);
				radius = 1.5;
				height = 1;
			}
		}

		const maxHealth = BREAKABLE_HEALTH[prop.kind] ?? 1;
		let hitAt = -1;
		animators.push(() => {
			const age = now - hitAt;
			if (hitAt < 0 || age > 0.35) {
				obj.rotation.set(0, rot, 0);
				obj.scale.set(1, 1, 1);
				return;
			}
			// Squash and wobble on a hit that didn't break it.
			const k = 1 - age / 0.35;
			obj.rotation.set(Math.sin(age * 60) * 0.12 * k, rot, Math.cos(age * 55) * 0.12 * k);
			obj.scale.set(1 + 0.12 * k, 1 - 0.15 * k, 1 + 0.12 * k);
		});
		liveBreakables.add(id);
		unregister.push(
			ctx.entities.damageables.add({
				id,
				team: 'neutral',
				kind: 'breakable',
				subkind: prop.kind,
				roomId,
				radius,
				maxHealth,
				health: maxHealth,
				position: () => ({ x: prop.x, y: height, z: prop.z }),
				onHit: () => {
					hitAt = now;
					// Cracks spread with damage taken.
					const taken = maxHealth - (ctx.entities.damageables.get(id)?.health ?? 0);
					cracks.forEach((m, i) => (m.visible ||= i < taken * 2));
				},
				onDeath: () => {
					obj.removeFromParent();
					removeCollider(c);
					ctx.entities.damageables.remove(id);
					liveBreakables.delete(id);
					if (!persistent) {
						env.smashedThisRun.add(id);
						return;
					}
					if (!record.cleared.includes(prop.id)) record.cleared.push(prop.id);
					wallRemains(prop);
					ctx.bus.emit('wall:broken', { id: prop.id, roomId, position: { x: prop.x, y: 0, z: prop.z } });
					ctx.kingdom.save();
				},
			}),
		);
	}

	/** What's left of a broken cracked wall: low rubble you can walk past. */
	function wallRemains(prop: PropDef): void {
		const rot = prop.rotation ?? 0;
		const remains = new Group();
		remains.name = `remains:${prop.id}`;
		remains.position.set(prop.x, 0, prop.z);
		remains.rotation.y = rot;
		group.add(remains);
		for (const [x, z, s] of [
			[-1.3, 0.2, 0.4],
			[1.25, -0.1, 0.5],
			[-0.4, 0.7, 0.25],
			[0.6, -0.8, 0.3],
		] as const) {
			mesh(new BoxGeometry(s, s * 0.6, s), mats.rubble, remains).position.set(x, s * 0.3, z);
		}
	}

	function buildChest(prop: PropDef): void {
		const kind = prop.kind === 'inherited-chest' ? 'inherited' : prop.kind === 'hidden-chest' ? 'hidden' : 'normal';
		const isOpen = () => (kind === 'inherited' ? env.inheritedOpened() : ctx.kingdom.room(roomId).cleared.includes(prop.id));
		const big = kind === 'inherited';
		const w = big ? 1.3 : 1;
		const d = big ? 0.85 : 0.7;
		const h = big ? 0.6 : 0.5;
		const obj = new Group();
		obj.name = `chest:${prop.id}`;
		obj.position.set(prop.x, 0, prop.z);
		obj.rotation.y = prop.rotation ?? 0;
		group.add(obj);
		const body = big ? mats.inherited : mats.chest;
		mesh(new BoxGeometry(w, h, d), body, obj).position.y = h / 2;
		mesh(new BoxGeometry(w + 0.04, 0.08, d + 0.04), mats.chestTrim, obj).position.y = h * 0.6;
		const lidPivot = new Group();
		lidPivot.position.set(0, h, -d / 2);
		obj.add(lidPivot);
		const lid = mesh(new BoxGeometry(w, 0.22, d), body, lidPivot);
		lid.position.set(0, 0.11, d / 2);
		mesh(new BoxGeometry(0.18, 0.2, 0.06), mats.chestTrim, lidPivot).position.set(0, 0, d + 0.02);
		if (big) {
			// The family's chest flies a banner, so it reads from across the square.
			const pole = mesh(new CylinderGeometry(0.04, 0.04, 2.2, 6), mats.doorFrame, obj);
			pole.position.set(-w / 2 - 0.2, 1.1, -d / 2);
			const banner = mesh(new PlaneGeometry(0.7, 0.45), mats.banner, obj);
			banner.position.set(-w / 2 + 0.17, 1.95, -d / 2);
			animators.push((t) => (banner.rotation.y = Math.sin(t * 2.2) * 0.25));
		}
		collider(rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2), Layer.static, prop.x, h / 2, prop.z, prop.rotation ?? 0);
		let lidOpen = isOpen() ? 1 : 0;
		animators.push(() => {
			const target = isOpen() ? 1 : 0;
			lidOpen += (target - lidOpen) * 0.2;
			lidPivot.rotation.x = -lidOpen * 1.9;
		});
		const id = `${roomId}:${prop.id}`;
		unregister.push(
			ctx.entities.interactables.add({
				id,
				roomId,
				radius: big ? 1.7 : 1.4,
				prompt: 'prompt.open',
				position: () => ({ x: prop.x, y: 0, z: prop.z }),
				enabled: () => !isOpen(),
				interact: () => {
					if (isOpen()) return;
					if (kind === 'inherited') env.markInheritedOpened();
					else ctx.kingdom.room(roomId).cleared.push(prop.id);
					ctx.bus.emit('chest:opened', { chestId: prop.id, kind, roomId, position: { x: prop.x, y: 0, z: prop.z } });
					ctx.kingdom.save();
				},
			}),
		);
	}

	/** Marker only: loot/ registers the bank interactable at this prop's position. */
	function buildBank(prop: PropDef): void {
		const obj = new Group();
		obj.name = 'bank';
		obj.position.set(prop.x, 0, prop.z);
		group.add(obj);
		mesh(new BoxGeometry(1.1, 0.9, 0.8), mats.bank, obj).position.y = 0.45;
		mesh(new BoxGeometry(0.5, 0.06, 0.1), mats.crack, obj).position.set(0, 0.91, 0);
		const post = mesh(new CylinderGeometry(0.05, 0.05, 1.8, 6), mats.doorFrame, obj);
		post.position.set(0.75, 0.9, 0);
		const sign = mesh(new CylinderGeometry(0.3, 0.3, 0.06, 16), mats.chestTrim, obj);
		sign.rotation.x = Math.PI / 2;
		sign.position.set(0.75, 1.75, 0.05);
		collider(rapier.ColliderDesc.cuboid(0.55, 0.45, 0.4), Layer.static, prop.x, 0.45, prop.z);
	}

	/**
	 * Greybox markers for set pieces another system brings to life: the crest-locked
	 * stash chest (generation/) and the forest seal (guardian/). Solid, no interactable.
	 */
	function buildMarker(prop: PropDef): void {
		const obj = new Group();
		obj.name = `${prop.kind}:${prop.id}`;
		obj.position.set(prop.x, 0, prop.z);
		obj.rotation.y = prop.rotation ?? 0;
		group.add(obj);
		if (prop.kind === 'stash-chest') {
			mesh(new BoxGeometry(1.2, 0.6, 0.8), mats.inherited, obj).position.y = 0.3;
			mesh(new BoxGeometry(1.24, 0.08, 0.84), mats.chestTrim, obj).position.y = 0.62;
			// The family crest on the lock plate, facing the heir.
			const crest = mesh(new CylinderGeometry(0.16, 0.16, 0.05, 6), mats.chestTrim, obj);
			crest.rotation.x = Math.PI / 2;
			crest.position.set(0, 0.36, 0.42);
			collider(rapier.ColliderDesc.cuboid(0.6, 0.35, 0.4), Layer.static, prop.x, 0.35, prop.z, prop.rotation ?? 0);
			return;
		}
		const stone = mesh(new BoxGeometry(1.2, 2.6, 0.7), mats.crackedWall, obj);
		stone.position.y = 1.3;
		stone.userData.cutaway = { side: 'interior' };
		const rune = mesh(new CylinderGeometry(0.3, 0.3, 0.05, 12), mats.tellIcon, obj);
		rune.rotation.x = Math.PI / 2;
		rune.position.set(0, 1.6, 0.37);
		collider(rapier.ColliderDesc.cuboid(0.6, 1.3, 0.35), Layer.static, prop.x, 1.3, prop.z);
	}

	/** Greybox shrine plinth. magic/ owns the offer; this is only the marker and its collider. */
	function buildShrine(prop: PropDef): void {
		const obj = new Group();
		obj.name = 'shrine';
		obj.position.set(prop.x, 0, prop.z);
		group.add(obj);
		mesh(new BoxGeometry(1.2, 0.9, 1.2), mats.shrine, obj).position.y = 0.45;
		mesh(new ConeGeometry(0.35, 0.8, 6), mats.chestTrim, obj).position.y = 1.3;
		collider(rapier.ColliderDesc.cuboid(0.6, 0.45, 0.6), Layer.static, prop.x, 0.45, prop.z);
	}

	/** The family house: walls, pitched roof, a front door facing south onto the yard. */
	function buildHouse(prop: PropDef): void {
		const w = 9;
		const d = 6;
		const h = 3.2;
		const body = solidBox({ x: prop.x, z: prop.z, w, d }, h, mats.wall, 'interior');
		body.name = 'house';
		const roofMat = mats.roof.clone();
		ownedMaterials.push(roofMat);
		// Square pyramid turned 45 degrees, then stretched to the footprint by its parent.
		const roofFrame = new Group();
		roofFrame.position.set(prop.x, h + 1.1, prop.z);
		roofFrame.scale.set(w / Math.SQRT2 + 0.4, 1, d / Math.SQRT2 + 0.4);
		group.add(roofFrame);
		const roof = mesh(new ConeGeometry(1, 2.2, 4, 1), roofMat, roofFrame);
		roof.rotation.y = Math.PI / 4;
		roof.userData.cutaway = { side: 'interior' };
		const door = mesh(new BoxGeometry(1.4, 2.2, 0.1), mats.door);
		door.position.set(prop.x, 1.1, prop.z + d / 2 + 0.05);
		for (const sx of [-2.8, 2.8]) {
			const win = mesh(new PlaneGeometry(1, 0.9), mats.banner);
			win.position.set(prop.x + sx, 1.8, prop.z + d / 2 + 0.02);
		}
	}

	return {
		group,
		doors,
		gaps,
		tellBoard: def.tellBoard ? boardArms.map((a) => a.door.id) : [],
		breakables: () => [...liveBreakables],
		animate(t, player) {
			now = t;
			for (const a of doorAnimators) a(player);
			for (const a of animators) a(t);
		},
		dispose() {
			for (const off of unregister) off();
			for (const c of colliders) world.removeCollider(c, false);
			colliders.clear();
			ctx.scene.remove(group);
			group.traverse((o) => {
				if (o instanceof Mesh) o.geometry.dispose();
				if (o instanceof Sprite) {
					o.material.map?.dispose();
					o.material.dispose();
				}
			});
			for (const m of ownedMaterials) m.dispose();
		},
	};
}

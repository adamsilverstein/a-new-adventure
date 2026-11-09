import { isShared, kit } from '@art/kit/index';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameContext } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { RoomId } from '@core/types';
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
	Vector3,
} from 'three';
import {
	doorPosition,
	doorWidth,
	inward,
	nearestOnSegment,
	type Rect,
	spanRect,
	subtractRects,
	WALL_HEIGHT,
	WALL_THICKNESS,
	wallSpans,
	yRotation,
} from './geometry';
import type { WorldMaterials } from './materials';
import { doorBlocked, RIVER_OPEN, ROOMS, tellBoardDoors, type BlockDef, type DoorDef, type DoorTell, type PropDef, type RoomDef, type RoomStateDef, type WallSide } from './rooms';
import { buildGlint } from './glint';
import { buildBarredMarker, buildExitMarker, buildExitPin } from './exit-markers';
import { bottomBand, buildTellPin, keepClear, PIN_EDGE, spreadPins, type PinAt, type ScreenBox, type TellPin } from './tell-pins';
import { placeClearOfHeir } from './caption-clear';
import { BARE_THRESHOLD_TELLS, buildTell, tellIcon, type Animator } from './tells';

/** A door tell's icon with its halo, on screen, metres. */
const TELL_ICON_SIZE = { w: 1.2, h: 1.2 };

/** What the system needs from the shared world while building a room. */
export interface BuildEnv {
	ctx: GameContext;
	mats: WorldMaterials;
	/** `roomId:propId` of pots, crates and barrels smashed this run; they come back next run. */
	smashedThisRun: Set<string>;
	inheritedOpened(): boolean;
	markInheritedOpened(): void;
	/** Origin of the attack combat/ is resolving this step, if any: long breakables measure from it. */
	attackOrigin(): { x: number; z: number } | null;
	/** Door the heir walked in through, if any. Its tell gets no screen-edge pin: they've just been there. */
	viaDoor?: string | null;
	/** True while a cinematic runs: exit markers and edge pins hide. */
	inCinematic?(): boolean;
	/** The heir pressed E at a barred door: world/ answers with a line and a knock (#209). */
	onBarred?(doorId: string): void;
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

const INDOOR_ROOMS = new Set<RoomId>(['cellar', 'chapel']);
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
	/** Where the heir stands this frame, for keeping door captions off it. */
	let heirAt: { x: number; z: number } | null = null;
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

	const area = def.area === 'forest' ? 'forest' : 'village';
	/** A scorched state burns the whole room: ash floor, bare black trees, charred brush and stumps (QA P5). */
	const burnt = state.tell?.kind === 'scorched';
	/** Indoor rooms get flagstones instead of grass. */
	const floor = INDOOR_ROOMS.has(roomId) ? 'stone' : burnt ? 'ash' : area;
	/** Stable per-room, per-piece seed, so a room looks the same on every visit. */
	const seedOf = (key: string): number => {
		let h = 2166136261;
		for (const ch of `${roomId}:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
		return h >>> 0;
	};

	/**
	 * A kit piece standing on a solid footprint: the piece is the visual, the
	 * box collider stays the rule. Tall pieces carry the cutaway tag.
	 */
	const solidPiece = (r: Rect, h: number, piece: Group, cutaway: CutawaySide | null, name: string): Group => {
		piece.position.set(r.x, 0, r.z);
		piece.name = name;
		group.add(piece);
		piece.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			o.name = name;
			if (cutaway && h > 1.5) o.userData.cutaway = { side: cutaway };
		});
		collider(rapier.ColliderDesc.cuboid(r.w / 2, h / 2, r.d / 2), Layer.static, r.x, h / 2, r.z);
		return piece;
	};

	// Floor, with real holes where the state has gaps.
	const { width, depth } = def.size;
	const gaps: Rect[] = state.blocks.filter((b) => b.kind === 'gap');
	const slab = 0.5;
	for (const r of subtractRects({ x: 0, z: 0, w: width, d: depth }, gaps)) {
		group.add(kit.ground(r, floor, seedOf('ground'), slab));
		collider(rapier.ColliderDesc.cuboid(r.w / 2, slab / 2, r.d / 2), Layer.static, r.x, -slab / 2, r.z);
	}
	// Pits: earth walls dropping to black, faces inward only. Shallower near the
	// camera side, so none shows under the low south wall (QA P3).
	for (const g of gaps) {
		const toSouth = depth / 2 + WALL_THICKNESS - (g.z + g.d / 2);
		const pit = kit.pit({ w: g.w, d: g.d, depth: Math.min(2.5, 0.6 + toSouth * 1.2), seed: seedOf(`pit:${g.x}:${g.z}`) });
		pit.position.set(g.x, 0, g.z);
		pit.name = 'pit';
		group.add(pit);
	}
	// A relic dropped where the floor later gave way rests on a mound of the fallen
	// floor, level with the lip, instead of hanging over the dark (QA P2). Visual only:
	// the pit still drops the heir, and loot/ recovers the relic from the lip.
	for (const relic of ctx.kingdom.get().relics) {
		if (relic.roomId !== roomId) continue;
		const { x, z } = relic.position;
		const gap = gaps.find((g) => Math.abs(x - g.x) < g.w / 2 && Math.abs(z - g.z) < g.d / 2);
		if (!gap) continue;
		const r = Math.min(0.6, gap.w / 2, gap.d / 2);
		const mound = kit.stones({
			at: [
				[0, -0.12, 0, r * 1.2],
				[-r * 0.6, -0.3, r * 0.3, r],
				[r * 0.55, -0.32, -r * 0.4, r * 0.9],
				[r * 0.1, -0.5, r * 0.6, r],
				[-r * 0.3, -0.55, -r * 0.6, r * 0.8],
			],
			seed: seedOf(`relic:${relic.id}`),
		});
		mound.name = `relic-mound:${relic.id}`;
		mound.position.set(x, 0, z);
		mound.traverse((o) => o instanceof Mesh && (o.userData.noCutaway = true));
		group.add(mound);
	}

	// Boundary walls with door openings cut out.
	for (const side of ['north', 'south', 'east', 'west'] as const) {
		for (const span of wallSpans(def, side)) {
			const r = spanRect(def, side, span);
			const h = WALL_HEIGHT[side];
			const seed = seedOf(`wall:${side}:${r.x}:${r.z}`);
			const piece = area === 'forest' ? kit.treeLine({ w: r.w, d: r.d, h, seed, burnt }) : kit.stoneWall({ w: r.w, d: r.d, h, seed });
			solidPiece(r, h, piece, side, `wall:${side}`);
		}
	}

	// Static blocks.
	for (const block of state.blocks) {
		switch (block.kind) {
			case 'gap':
				break;
			case 'water': {
				const banks = kit.banks({ w: block.w, d: block.d, seed: seedOf(`water:${block.id ?? block.x}`) });
				banks.position.set(block.x, 0, block.z);
				group.add(banks);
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
				else solidPiece(block, block.h ?? 3, blockPiece(block), 'interior', `block:${block.id ?? block.kind}`);
				break;
			case 'platform':
			case 'rubble':
			case 'tree':
				solidPiece(block, block.h ?? (block.kind === 'tree' ? 3 : 0.6), blockPiece(block), 'interior', `block:${block.id ?? block.kind}`);
				break;
		}
	}

	const pins: TellPin[] = [];
	/** This frame's pin points, one per pin, reused so the pin loop allocates nothing (#200). */
	const aims: (PinAt | null)[] = [];
	const pinTarget = new Vector3();
	/** Lit thresholds, hidden with the pins during cinematics. */
	const exitMarkers: Group[] = [];
	const boardArms: { door: DoorDef; tell: DoorTell }[] = [];
	const boardDoors = tellBoardDoors(def);
	const doors = def.doors.map((door) => buildDoor(door));
	if (def.tellBoard && boardArms.length) buildTellBoard(def.tellBoard, boardArms);
	const cleared = new Set(record.cleared);
	for (const prop of state.props) buildProp(prop);
	// Grass, flowers, ferns and pebbles, kept off blocks, props, gaps and doorways.
	const avoid = [
		...state.blocks,
		...state.props.map((p) => ({ x: p.x, z: p.z, w: 1.6, d: 1.6 })),
		...def.doors.map((door) => {
			const at = doorPosition(def, door);
			return { x: at.x, z: at.z, w: 3, d: 3 };
		}),
	];
	if (floor !== 'stone') group.add(kit.scatter({ w: width, d: depth, area, seed: seedOf('scatter'), avoid, burnt }));
	ctx.scene.add(group);

	/**
	 * The kit piece for a static block. Level teams name blocks for what they
	 * are (`tent-w`, `felled-log`, `campfire`), so the id picks the piece where
	 * it says what the block is, and kind, area and shape decide the rest.
	 */
	function blockPiece(block: BlockDef): Group {
		const id = block.id ?? '';
		const f = { w: block.w, d: block.d, h: block.h ?? (block.kind === 'tree' || block.kind === 'wall' || block.kind === 'pillar' ? 3 : 0.6), seed: seedOf(`block:${id || `${block.x}:${block.z}`}`), burnt };
		const thin = Math.min(block.w, block.d) < 1.2;
		if (/stump|^char-/.test(id)) return kit.stump({ seed: f.seed, burnt, w: Math.min(f.w, f.d), h: f.h });
		if (/tent/.test(id)) return kit.tent(f);
		if (/campfire/.test(id)) return kit.campfire(f);
		if (/woodpile/.test(id)) return kit.woodpile(f);
		if (/(felled|fallen)-log/.test(id)) return kit.log(f);
		if (/trough/.test(id)) return kit.trough(f);
		if (/stall/.test(id)) return kit.stall(f);
		if (/shelf/.test(id)) return kit.shelf(f);
		if (/fence/.test(id)) return kit.fence(f);
		if (/thicket|hedge/.test(id)) return kit.thicket(f);
		switch (block.kind) {
			case 'wall':
				if (area === 'forest') return thin || f.h < 2 ? kit.thicket(f) : kit.outcrop(f);
				return thin ? kit.stoneWall(f) : kit.house(f);
			case 'pillar':
				return area === 'forest' ? kit.standingStone(f) : kit.column(f);
			case 'platform':
				if (/step|plinth|altar/.test(id)) return kit.slab(f);
				return area === 'forest' && f.h <= 0.3 ? kit.planks(f) : kit.platform(f);
			case 'tree':
				return f.h < 2 ? kit.thicket(f) : kit.grove(f, area);
			default:
				return kit.rockPile(f, area);
		}
	}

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
		const piece = kit.door({ w, low, depth: WALL_THICKNESS + 0.1, seed: seedOf(`door:${door.id}`) });
		piece.frame.position.z = -0.05;
		local.add(piece.frame);
		if (!low) piece.frame.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: door.side }));

		if (def.area === 'village' && target?.area === 'forest') buildForestGate(local, w, door.side);

		// Threshold floor and a backstop just outside, so the opening never leads into the void.
		const out = WALL_THICKNESS + 0.6;
		const sill = { x: p.x - (n.x * out) / 2, z: p.z - (n.z * out) / 2 };
		const along = door.side === 'north' || door.side === 'south';
		group.add(kit.ground({ x: sill.x, z: sill.z, w: along ? w : out, d: along ? out : w }, floor, seedOf('ground'), slab));
		collider(rapier.ColliderDesc.cuboid((along ? w : out) / 2, slab / 2, (along ? out : w) / 2), Layer.static, sill.x, -slab / 2, sill.z);
		const back = { x: p.x - n.x * (out + 0.25), z: p.z - n.z * (out + 0.25) };
		collider(rapier.ColliderDesc.cuboid(along ? w / 2 : 0.25, 1.5, along ? 0.25 : w / 2), Layer.static, back.x, 1.5, back.z);

		// Leaf hinged on the left post; swings away as the heir comes near.
		const hinge = new Group();
		hinge.position.set(-w / 2, 0, -WALL_THICKNESS / 2);
		local.add(hinge);
		hinge.add(piece.leaf);
		piece.leaf.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			o.castShadow = true;
			if (!low) o.userData.cutaway = { side: door.side };
		});
		let swing = 0;
		let nearDoor = Infinity;

		const blocked = doorBlocked(ROOMS, roomId, record.stateId, door.id, ctx.kingdom.room(door.to).stateId, { stateOf: (id) => ctx.kingdom.get().rooms[id]?.stateId ?? 'base', sealBroken: (id) => RIVER_OPEN && ctx.kingdom.get().seals[id]?.broken === true });
		if (blocked) {
			for (const rz of [0.5, -0.5]) {
				const plank = kit.plank({ w: w + 0.5, seed: seedOf(`barricade:${door.id}:${rz}`) });
				plank.position.set(0, 1.1, 0.15 + rz * 0.05);
				plank.rotation.z = rz;
				local.add(plank);
			}
			collider(rapier.ColliderDesc.cuboid(along ? w / 2 : 0.2, 1.5, along ? 0.2 : w / 2), Layer.static, p.x, 1.5, p.z);
			// A cross where an open door has its light, and an answer when the heir presses E at it (#209).
			const barred = buildBarredMarker(w, mats);
			local.add(barred);
			exitMarkers.push(barred);
			const at = { x: p.x + n.x * 0.9, y: 0, z: p.z + n.z * 0.9 };
			unregister.push(
				ctx.entities.interactables.add({
					id: `${roomId}:door:${door.id}`,
					roomId,
					radius: 1.6,
					prompt: 'prompt.barred',
					position: () => at,
					enabled: () => true,
					interact: () => env.onBarred?.(door.id),
				}),
			);
		}

		// Tell for the room behind this door.
		let tellKind: DoorTell['kind'] | null = null;
		if (target) {
			const behind = ctx.kingdom.room(door.to);
			const tell = target.states[behind.stateId]?.tell;
			if (behind.stateId !== 'base' && tell) {
				tellKind = tell.kind;
				if (boardDoors.includes(door)) boardArms.push({ door, tell });
				const fresh = behind.changedInGeneration === ctx.kingdom.get().generation && behind.changedInGeneration > 0;
				const visual = buildTell(tell, mats, fresh, door.side);
				local.add(visual.group);
				const caption = visual.group.getObjectByName('tell-caption');
				const halo = visual.group.getObjectByName('tell-halo');
				const captionHome = caption?.position.clone();
				const icon = visual.group.getObjectByName('tell-icon-anchor');
				const iconHome = icon?.position.clone();
				let lastT: number | null = null;
				animators.push((t) => {
					const dt = lastT === null ? 0 : t - lastT;
					lastT = t;
					visual.animate(t);
					if (halo?.visible) halo.lookAt(ctx.camera.position);
					// The icon steps off the heir too: at an east or west door it sat on an arriving heir's head (#241 review).
					if (icon && iconHome) placeClearOfHeir(icon, iconHome, heirAt, ctx.camera, dt, TELL_ICON_SIZE);
					if (!caption || !captionHome) return;
					caption.visible = nearDoor < 6;
					if (caption.visible) placeClearOfHeir(caption, captionHome, heirAt, ctx.camera, dt);
				});
				// Off screen, the tell rides the screen edge, unless a signpost already points at it or the heir just came through it.
				const anchor = visual.group.getObjectByName('tell-icon-anchor');
				if (anchor && door.id !== env.viaDoor && !boardDoors.includes(door)) {
					const pin = buildTellPin(tell, mats, () => anchor.getWorldPosition(pinTarget), p);
					pin.group.name = `tell-pin:${door.id}`;
					group.add(pin.group);
					pins.push(pin);
					animators.push(pin.animate);
				}
			}
		}

		// Every open exit gets a lit threshold, and an edge arrow while it's off screen, except the
		// door the heir just came through. A door with a tell pin already has its arrow.
		if (!blocked) {
			const style = INDOOR_ROOMS.has(roomId) ? 'indoor' : area;
			// A changed room's tell owns the threshold: its flood or scorch marks stay uncovered (#199),
			// unless it leaves the floor bare (#204).
			const bare = tellKind === null || BARE_THRESHOLD_TELLS.has(tellKind);
			const marker = buildExitMarker(w, style, mats, seedOf(`exit:${door.id}`), bare);
			marker.group.name = `exit-marker:${door.id}`;
			local.add(marker.group);
			exitMarkers.push(marker.group);
			animators.push(marker.animate);
			const hasTellPin = pins.some((pin) => pin.group.name === `tell-pin:${door.id}`);
			if (door.id !== env.viaDoor && !hasTellPin) {
				const target = new Vector3();
				const pin = buildExitPin(mats, () => marker.anchor.getWorldPosition(target), p);
				pin.group.name = `exit-pin:${door.id}`;
				group.add(pin.group);
				pins.push(pin);
				animators.push(pin.animate);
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
		const well = kit.well({ r, h, seed: seedOf('well') });
		well.name = 'block:well';
		well.position.set(block.x, 0, block.z);
		group.add(well);
		well.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: 'interior' }));
		const water = mesh(new CylinderGeometry(r * 0.75, r * 0.75, 0.05, 16), mats.water, well);
		water.position.y = h - 0.15;
		water.castShadow = false;
		collider(rapier.ColliderDesc.cuboid(block.w / 2, h / 2, block.d / 2), Layer.static, block.x, h / 2, block.z);
	}

	/** Signpost with an arm per changed room, each pointing at its door and carrying that tell's icon (no words, #210). */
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
			const plank = kit.plank({ w: 1.3, h: 0.28, d: 0.12, seed: seedOf(`arm:${door.id}`) });
			plank.rotation.y = Math.PI / 2;
			plank.position.z = 0.65;
			arm.add(plank);
			const tip = mesh(new ConeGeometry(0.22, 0.35, 3), mats.barricade, arm);
			tip.rotation.x = Math.PI / 2;
			tip.position.z = 1.45;
			const icon = tellIcon(tell.kind, mats);
			icon.group.scale.setScalar(0.8);
			icon.group.position.set(0, 0.45, 1.25);
			arm.add(icon.group);
			// No caption: the words live at the door, once (#210). Floating out in the square they strayed
			// onto the bank box and the heir, and doubled up with the door's own.
			animators.push(icon.animate);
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
		/** Half-length of a long breakable (rotten log, cracked wall) hit along its length; 0 for round ones. */
		let along = 0;
		switch (prop.kind) {
			case 'pot': {
				obj.add(kit.pot({ seed: seedOf(prop.id) }));
				c = collider(rapier.ColliderDesc.cylinder(0.37, 0.3), Layer.breakable, prop.x, 0.37, prop.z);
				radius = 0.4;
				height = 0.4;
				break;
			}
			case 'crate': {
				obj.add(kit.crate({ seed: seedOf(prop.id) }));
				const crack = mesh(new BoxGeometry(0.05, 0.6, 0.92), mats.crack, obj);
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
				obj.add(kit.barrel({ seed: seedOf(prop.id) }));
				const crack = mesh(new BoxGeometry(0.05, 0.5, 0.05), mats.crack, obj);
				crack.position.set(0, 0.5, 0.39);
				crack.visible = false;
				cracks.push(crack);
				c = collider(rapier.ColliderDesc.cylinder(0.475, 0.36), Layer.breakable, prop.x, 0.475, prop.z);
				radius = 0.45;
				height = 0.5;
				break;
			}
			case 'bramble': {
				obj.add(kit.bramble({ seed: seedOf(prop.id), material: burnt ? mats.brambleSinged : mats.brambleKit }));
				c = collider(rapier.ColliderDesc.cylinder(0.4, 0.45), Layer.breakable, prop.x, 0.4, prop.z);
				radius = 0.5;
				height = 0.4;
				break;
			}
			case 'rotten-log': {
				// Low enough to show what's behind it, cracks spreading as it's hit.
				obj.add(kit.rottenLog({ seed: seedOf(prop.id) }));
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
				// Hit as a capsule along the log (see `position` below), not a 1.5 m circle that
				// reached well past its front and back.
				radius = 0.55;
				along = 1.45;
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
				// Hit along the wall's face like the rotten log, not from 1.5 m in front of it.
				radius = 0.5;
				along = 1.45;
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
				position: () => {
					// Nearest the swing or spell being resolved, else the heir (dash strikes).
					const from = env.attackOrigin() ?? ctx.entities.player?.position;
					if (!along || !from) return { x: prop.x, y: height, z: prop.z };
					const q = nearestOnSegment(from, prop, along, rot);
					return { x: q.x, y: height, z: q.z };
				},
				onHit: () => {
					hitAt = now;
					// Cracks spread with damage taken.
					const taken = maxHealth - (ctx.entities.damageables.get(id)?.health ?? 0);
					cracks.forEach((m, i) => (m.visible ||= i < taken * 2));
				},
				onDeath: () => {
					obj.removeFromParent();
					// Kit meshes are heavy; free them now rather than holding them until the room unloads.
					obj.traverse((o) => o instanceof Mesh && !isShared(o.geometry) && o.geometry.dispose());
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
		const piece = kit.chest({ family: big, seed: seedOf(prop.id) });
		obj.add(piece.group);
		const lidPivot = piece.lid;
		if (big) {
			// The family's chest flies a banner, so it reads from across the square.
			const pole = mesh(new CylinderGeometry(0.04, 0.04, 2.2, 6), mats.doorFrame, obj);
			pole.position.set(-w / 2 - 0.2, 1.1, -d / 2);
			const banner = kit.banner({ seed: seedOf(prop.id) });
			banner.position.set(-w / 2 + 0.17, 1.95, -d / 2);
			obj.add(banner);
			animators.push((t) => (banner.rotation.y = Math.sin(t * 2.2) * 0.25));
		}
		collider(rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2), Layer.static, prop.x, h / 2, prop.z, prop.rotation ?? 0);
		if (prop.prize || prop.glint) {
			// A detour prize: glints until it's opened, so the door's tell promises something (prizes.ts).
			const glint = buildGlint();
			glint.group.position.set(prop.x, 0, prop.z);
			group.add(glint.group);
			animators.push((t) => glint.animate(t, !isOpen()));
		}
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
		obj.add(kit.bank({ seed: seedOf(prop.id) }));
		collider(rapier.ColliderDesc.cuboid(0.55, 0.45, 0.4), Layer.static, prop.x, 0.45, prop.z);
	}

	/**
	 * Markers for set pieces another system brings to life: the crest-locked
	 * stash chest (generation/) and the forest seal (guardian/). Solid, no interactable.
	 */
	function buildMarker(prop: PropDef): void {
		const obj = new Group();
		obj.name = `${prop.kind}:${prop.id}`;
		obj.position.set(prop.x, 0, prop.z);
		obj.rotation.y = prop.rotation ?? 0;
		group.add(obj);
		if (prop.kind === 'stash-chest') {
			// The family crest on the lock plate faces the heir.
			obj.add(kit.stashChest({ seed: seedOf(prop.id) }));
			collider(rapier.ColliderDesc.cuboid(0.6, 0.35, 0.4), Layer.static, prop.x, 0.35, prop.z, prop.rotation ?? 0);
			return;
		}
		const seal = kit.sealStone({ seed: seedOf(prop.id) });
		seal.group.traverse((o) => o instanceof Mesh && o.name === 'kit:seal-stone:mesh' && (o.userData.cutaway = { side: 'interior' }));
		obj.add(seal.group);
		animators.push((t) => seal.glow.scale.setScalar(1 + Math.sin(t * 2) * 0.08));
		collider(rapier.ColliderDesc.cuboid(0.6, 1.3, 0.35), Layer.static, prop.x, 1.3, prop.z);
	}

	/** The shrine. magic/ owns the offer; this is only the altar and its collider. */
	function buildShrine(prop: PropDef): void {
		const obj = new Group();
		obj.name = 'shrine';
		obj.position.set(prop.x, 0, prop.z);
		group.add(obj);
		const shrine = kit.shrine({ seed: seedOf(prop.id) });
		obj.add(shrine.group);
		animators.push((t) => {
			shrine.glow.position.y = 1.35 + Math.sin(t * 1.6) * 0.08;
			shrine.glow.rotation.y = t * 0.8;
		});
		collider(rapier.ColliderDesc.cuboid(0.6, 0.45, 0.6), Layer.static, prop.x, 0.45, prop.z);
	}

	/** The family house: plaster and timber under a terracotta roof, its door facing south onto the yard. */
	function buildHouse(prop: PropDef): void {
		const f = { w: 9, d: 6, h: 3.2, seed: seedOf(prop.id) };
		solidPiece({ x: prop.x, z: prop.z, w: f.w, d: f.d }, f.h, kit.house(f), 'interior', 'house');
	}

	/**
	 * Where hud/ and the minimap sit, for the pins: re-read from the DOM only after one of them, or
	 * the overlay, changes size or the minimap shows or hides, since reading boxes every frame can
	 * force a layout (#200).
	 */
	let hudLayoutDirty = true;
	let pinBottom: number = PIN_EDGE.bottom;
	let pinAvoid: ScreenBox | null = null;
	const watched = new Set<Element>();
	const markDirty = () => {
		hudLayoutDirty = true;
	};
	const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(markDirty);
	const shows = typeof MutationObserver === 'undefined' ? null : new MutationObserver(markDirty);
	function watch(el: Element | null, attributes = false): void {
		if (!el || watched.has(el)) return;
		watched.add(el);
		hudLayoutDirty = true;
		resizes?.observe(el);
		if (attributes) shows?.observe(el, { attributes: true, attributeFilter: ['data-visible'] });
	}
	function readHudLayout(): void {
		const stack = ctx.overlay.querySelector('.hud-toasts');
		const map = ctx.overlay.querySelector<HTMLElement>('.minimap');
		watch(ctx.overlay);
		watch(stack);
		watch(map, true);
		if (!hudLayoutDirty && resizes && shows) return;
		hudLayoutDirty = false;
		pinBottom = hudBottomBand(stack);
		pinAvoid = minimapBox(map);
	}

	/**
	 * The bottom band for edge pins: just above the top of hud/'s bottom stack (captions, notes,
	 * the controls hint), read from the DOM since its height in screen units changes with the
	 * window size (#249 review).
	 */
	function hudBottomBand(stack: Element | null): number {
		if (!stack) return bottomBand(null, 0);
		const frame = ctx.overlay.getBoundingClientRect();
		const top = stack.getBoundingClientRect().top - frame.top;
		return bottomBand(top, frame.height);
	}

	/** The minimap's box on screen, normalised, while settings/ shows it, so the top-right pins keep clear (#249 review). */
	function minimapBox(map: HTMLElement | null): ScreenBox | null {
		// It fades out with opacity but stays laid out, so its box is only in the way while shown.
		if (!map || map.dataset.visible !== 'true') return null;
		const b = map.getBoundingClientRect();
		if (b.width === 0 || b.height === 0) return null;
		const f = ctx.overlay.getBoundingClientRect();
		const nx = (px: number) => (2 * (px - f.left)) / f.width - 1;
		const ny = (py: number) => 1 - (2 * (py - f.top)) / f.height;
		return { x0: nx(b.left), x1: nx(b.right), y0: ny(b.bottom), y1: ny(b.top) };
	}

	return {
		group,
		doors,
		gaps,
		tellBoard: def.tellBoard ? boardArms.map((a) => a.door.id) : [],
		breakables: () => [...liveBreakables],
		animate(t, player) {
			now = t;
			heirAt = player;
			// Captions and pins project through the camera; bring it up to date even when nothing renders.
			ctx.camera.updateMatrixWorld();
			for (const a of doorAnimators) a(player);
			for (const a of animators) a(t);
			const hide = env.inCinematic?.() ?? false;
			for (const m of exitMarkers) m.visible = !hide;
			if (pins.length) {
				readHudLayout();
				const bottom = pinBottom;
				// Each pin's point is its own and rewritten every frame, so spread them in place (#200).
				aims.length = pins.length;
				for (let i = 0; i < pins.length; i++) aims[i] = hide ? null : pins[i]!.aim(ctx.camera, bottom);
				keepClear(spreadPins(aims, bottom, true), pinAvoid, true);
				for (let i = 0; i < pins.length; i++) pins[i]!.place(aims[i] ?? null, ctx.camera);
			}
		},
		dispose() {
			resizes?.disconnect();
			shows?.disconnect();
			for (const off of unregister) off();
			for (const c of colliders) world.removeCollider(c, false);
			colliders.clear();
			ctx.scene.remove(group);
			group.traverse((o) => {
				// Cached kit geometry is shared with the next visit; everything else goes.
				if (o instanceof Mesh && !isShared(o.geometry)) o.geometry.dispose();
				if (o instanceof Sprite) {
					o.material.map?.dispose();
					o.material.dispose();
				}
			});
			for (const m of ownedMaterials) m.dispose();
		},
	};
}

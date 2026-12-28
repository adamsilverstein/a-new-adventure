import { type Neighbour, crackShape, isShared, kit, runeShape, speciesNamed, wellWater } from '@art/kit/index';
import type { Habitat, HouseLights, Landmark, Mended } from '@art/kit/index';
import type { Clippings } from '@art/kit/living/clippings';
import type * as RiverKit from '@art/kit/river/index';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameContext } from '@core/context';
import { lyingRelics } from '@core/kingdom';
import { nameplateBox, screenBoxOf } from '@core/nameplate';
import type { GameEvents } from '@core/events';
import { groups, Layer } from '@core/physics';
import type { RoomId } from '@core/types';
import { nextProject, projectStep, type VillageProjectId } from '@core/village';
import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	CylinderGeometry,
	Group,
	type Material,
	Mesh,
	MeshBasicMaterial,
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
	SILL_DEPTH,
	sillRect,
	spanRect,
	subtractRects,
	WALL_HEIGHT,
	WALL_THICKNESS,
	wallPieceRect,
	wallSpans,
	yRotation,
	inRect,
} from './geometry';
import { framesDoor, namedPiece } from './block-names';
import type { WorldMaterials } from './materials';
import { doorBlocked, RIVER_OPEN, ROOMS, signSpot, tellBoardDoors, type BlockDef, type DoorDef, type DoorTell, type PropDef, type RoomDef, type RoomStateDef, type WallSide } from './rooms';
import { BOAT_ID } from './rooms/boats';
import { buildGlint } from './glint';
import { floorPlan, groundInput, pitDepth, seedFor } from './floor-plan';
import { buildLiving, type Living } from './living';
import { buildBarredMarker, buildExitMarker, buildExitPin, exitPinSize } from './exit-markers';
import { buildGoalPin, clearSpot, covers, FOE_COLOUR, FOE_INSET, foeSize, type GoalPin } from './goal-pin';
import { INDOOR_ROOMS } from './indoors';
import { homeLights, lampPool } from './lamps';
import { besideHeir, bottomBand, buildTellPin, EXIT_BAND_MIN, joins, sitsOn, keepClear, nextClear, PIN_EDGE, spreadPins, type PinAt, type ScreenBox, type TellPin } from './tell-pins';
import { HEIR_HALF_WIDTH, HEIR_HEIGHT, placeClearOfHeir } from './caption-clear';
import { BARE_THRESHOLD_TELLS, buildTell, captionBox, sizeCaption, slideIn, tellIcon, type Animator } from './tells';
import { showsSeal } from './seals';
import { LANDMARKS, wildness } from './wildness';
import { waystonesIn, type WaystoneDef } from './waystones';
import { type Stream, stream, type StreamLayout } from '@art/kit/living/stream';
import { boardsAlongZ, meets, millPose, openBanks, overlaps, riverPieceFor } from './river';

/** A door tell's icon with its halo, on screen, metres. */
const TELL_ICON_SIZE = { w: 1.2, h: 1.2 };

/** How far a door frame stands out from each face of its wall, metres. */
const FRAME_PROUD = 0.08;

/** Seconds a door's seal slab takes to sink into the ground once its seal breaks. */
const SEAL_SINK_SECONDS = 1.4;

/** A wall this low doesn't stop the heir's bolts: they fly over it (#748). */
const LOW_WALL = 1;

/** What a block's collider meets: everything, but for bolts over a low wall. */
const colliderFilter = (b: BlockDef): number => (b.kind === 'wall' && (b.h ?? 3) <= LOW_WALL ? 0xffff & ~Layer.projectile : 0xffff);

/** Seconds a broken plank takes to tumble out of sight. */
const PLANK_FALL_SECONDS = 0.8;

/** How far below the floor walkable river shallows sit: just under the heir's feet, so they wade. */
const SHALLOWS_DEPTH = 0.06;

/** How far down the water in a stream's deep channel lies, metres. */
const CHANNEL_LEVEL = -0.24;

/** Radians a second the mill wheel turns. */
const MILL_WHEEL_SPEED = 0.6;

/** How long the chest's picture hangs over the door back, and how long it takes to come and go. */
const CHEST_PIN_SECONDS = 4;
const CHEST_PIN_EASE = 0.25;

/** A plank's id: its block id, or its place for an unnamed one. */
export const plankId = (b: BlockDef): string => b.id ?? `plank:${b.x}:${b.z}`;

/** A door tell's caption shows while the heir is this close to the door, metres. */
const TELL_CAPTION_RANGE = 6;

export type GoalTarget = NonNullable<GameEvents['goal:point']['target']>;

/** What the system needs from the shared world while building a room. */
/** The glowing ring on a sealed door `h` high. */
function doorRune(h: number, mats: WorldMaterials): Mesh {
	const rune = new Mesh(runeShape(Math.min(0.55, h * 0.3), 0.07, Math.min(0.9, h * 0.5)), mats.sealRune);
	rune.receiveShadow = true;
	return rune;
}

/** What the forest shows first and the village doesn't, for its shaders to be built before the heir gets there. */
export function forestFirsts(mats: WorldMaterials): Object3D[] {
	return [kit.bramble({ seed: 1, material: mats.brambleKit }), lampPool()];
}

/** What the river shows first, for its shaders to be built before the heir gets there. */
export function riverFirsts({ riverKit }: typeof RiverKit, mats: WorldMaterials): Object3D[] {
	return [riverKit.water({ w: 2, d: 2 }).group, doorRune(2.9, mats), riverKit.castleCard(0).group];
}

export interface BuildEnv {
	ctx: GameContext;
	mats: WorldMaterials;
	/** `roomId:propId` of pots, crates and barrels smashed this run; they come back next run. */
	smashedThisRun: Set<string>;
	inheritedOpened(): boolean;
	markInheritedOpened(): void;
	/** Origin of the attack combat/ is resolving this step, if any: long breakables measure from it. */
	attackOrigin(): { x: number; z: number } | null;
	/** Door the heir walked in through, if any. Its tell gets no screen-edge pin, and no label until they walk away from it: they've just been there. */
	viaDoor?: string | null;
	/** True while a cinematic runs, an heir lies fallen, or the camera is off on a view of its own (`entities.view`): exit markers, edge pins and door labels hide. */
	inCinematic?(): boolean;
	/** True while the ancestor's letter is up: a door's words wait, its picture stays (#726). */
	reading?(): boolean;
	/** True while a guardian kneels and the heir has yet to spare or slay it: the goal star goes, and any door's arrow that would sit on the choice. */
	choosing?(): boolean;
	/** True while a guardian hunts from the trees: no arrow to a door lies over its warning or the heir. */
	hunted?(): boolean;
	/** The heir pressed E at a barred door: world/ answers with a line and a knock (#209). */
	onBarred?(doorId: string): void;
	/** Whether a waystone is lit (KingdomSave.waystones). Without it the room builds no waystones. */
	waystoneLit?(id: string): boolean;
	/** The waystone a stone takes the heir to now, or null while it leads nowhere. */
	waystoneTo?(id: string): string | null;
	/** The heir pressed E at a waystone that leads somewhere. */
	onWaystone?(from: string, to: string): void;
	/** The river kit, once world/ has loaded it (after the title card). Without it a river room builds in the forest's kit. */
	river?: typeof RiverKit | null;
	/** Where cut grass flies, kept across rooms. Without it, grass is cut with no burst (reduced motion). */
	clippings?: Clippings | null;
}

export interface DoorVisual {
	def: DoorDef;
	blocked: boolean;
	tell: DoorTell['kind'] | null;
	/** The seal this door waits on (`sealedBy` on either side), if any. */
	seal: string | null;
	/** Shut by its seal right now: it shows the seal slab, not planks. */
	sealed: boolean;
}

/** How near a tree stands to what shakes it, metres. */
const SHAKE_REACH = 3.6;
/** Seconds an ambush's planks take to fall across a door, and how far, metres. */
const SLAM_SECONDS = 0.16;
const SLAM_DROP = 2.6;
/** Seconds from its planks working loose to the last of them gone. */
const PLANK_FALL = 1.5;

/** A shut door's bar, lifted when the door opens. */
interface Barrier {
	open(): void;
}

interface LivePlank {
	collider: RAPIER.Collider;
	piece: Group;
}

/** The guardian the heir fights: where it stands, and whether a blow is on its way. */
export interface Opponent {
	x: number;
	z: number;
	windingUp: boolean;
}

export interface BuiltRoom {
	group: Group;
	doors: DoorVisual[];
	gaps: Rect[];
	/** Whether a spot has dry floor: inside the room, no water, and no gap or broken plank. */
	dry(x: number, z: number): boolean;
	/** Door ids the village signpost points at (doors into changed rooms). */
	tellBoard: string[];
	/** Live breakable ids in this room. */
	breakables(): string[];
	/** Plank ids still whole this visit. */
	planks(): string[];
	/** Waystone ids standing in this room. */
	waystones: string[];
	/** Drop a plank for the rest of this visit: it becomes a gap. Its centre, or null if there's no such whole plank. */
	breakPlank(id: string): { x: number; y: number; z: number } | null;
	/** The outdoor floor and its grass, or null on flagstones. */
	living: Living | null;
	/** The room's water, or null in a dry one. */
	stream: Stream | null;
	/** Open every door here held by this seal, now that it's broken. The door ids it opened. */
	unseal(sealId: string): string[];
	/** Slam every open door behind dropped planks, or lift them again. */
	/** `still`: lift the planks away with no fall (reduced motion). */
	shutDoors(shut: boolean, still?: boolean): void;
	/** Make what `shutDoors` puts up and draw it once, unseen, so the slam has nothing to build. */
	readyDoors(): void;
	/** Lead the heir to a door, a prop or a guardian with the goal's star (#571), or put it away. */
	point(target: GoalTarget | null): void;
	/** Hang the picture of the family's chest over this door for a moment: it was left shut (#726). */
	remind(doorId: string): void;
	/** Show the family house mended this far, with this many of its lights lit (#700), and the sign where the next coins go. */
	mendHouse(step: number, lit: number, next: VillageProjectId | null): void;
	/** Mark the guardian the heir fights while it is out of the picture (#651), or stop. */
	oppose(foe: (() => Opponent | null) | null): void;
	/** Shake the trees round a point for a while. */
	shakeTrees(x: number, z: number, seconds: number): void;
	/** The star as drawn: where on screen, and whether it is pinned to the edge. Null while it is away. */
	pointer(): { x: number; y: number; edge: boolean } | null;
	animate(t: number, player: { x: number; z: number } | null): void;
	dispose(): void;
}

type CutawaySide = WallSide | 'interior';

/** Who lives in each of the village's other houses. */
const NEIGHBOURS: Record<string, Neighbour | undefined> = { 'house-northeast': 'inn', 'house-southwest': 'cottage', 'house-southeast': 'smithy' };

const SIDE_YAW: Record<WallSide, number> = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 };
/** The step under the family house's door, from the house's centre. */
const DOORSTEP = { x: 1.15, y: 0.32, z: 3.16 };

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
/** The cracks a crate, barrel and rotten log show once hit, down the face from the top. */
const CRATE_CRACK = [
	[0.02, 0.8],
	[0.13, 0.56],
	[0.03, 0.36],
	[0.12, 0.1],
] as const;
const LID_CRACK = [
	[-0.36, 0.2],
	[-0.12, 0.05],
	[0.08, 0.12],
	[0.34, -0.22],
] as const;
/** Splits along the top rail of a crate with no lid: short ones, which grow no splinters to stick out past it. */
const RAIL_CRACKS = [
	[
		[-0.35, 0.012],
		[-0.02, -0.012],
	],
	[
		[0, 0.012],
		[0.33, -0.012],
	],
] as const;
const BARREL_CRACK = [
	[-0.03, 0.75],
	[0.04, 0.56],
	[-0.02, 0.42],
	[0.02, 0.25],
] as const;
const LOG_CRACK = [
	[-0.02, 0.4],
	[0.05, 0.12],
	[-0.05, -0.1],
	[0.02, -0.4],
] as const;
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
	/** Trees and thickets that something in them can shake, and the clock time each shakes from and until. */
	const trees: { piece: Group; x: number; z: number; from: number; until: number }[] = [];
	animators.push((t) => {
		for (const { piece, x, from, until } of trees) piece.rotation.z = t < until ? 0.06 * Math.min(1, (t - from) * 8, (until - t) * 4) * Math.sin(t * 24 + x) : 0;
	});
	/** Every stretch of water drawn, and what stands in it: for the stream's map. */
	const currents: StreamLayout['water'][number][] = [];
	const inWater: { posts: Rect[]; stones: StreamLayout['stones'][number][] } = { posts: [], stones: [] };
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

	/** A dark crack along `points` on the face at `z`. */
	const crackPath = (parent: Object3D, points: readonly (readonly [number, number])[], z: number, width: number, visible = true, depth = 0.04): Mesh => {
		const crack = mesh(crackShape(points, width, depth, 1 + points.length), mats.crack, group);
		parent.add(crack);
		crack.position.z = z;
		crack.visible = visible;
		return crack;
	};

	/** Fixed collider. `rotation` about Y in radians. */
	const collider = (desc: RAPIER.ColliderDesc, layer: number, x: number, y: number, z: number, rotation = 0, filter = 0xffff): RAPIER.Collider => {
		desc.setTranslation(x, y, z).setRotation(yRotation(rotation)).setCollisionGroups(groups(layer, filter));
		const c = world.createCollider(desc);
		colliders.add(c);
		return c;
	};
	const removeCollider = (c: RAPIER.Collider) => {
		if (!colliders.delete(c)) return;
		world.removeCollider(c, false);
	};

	let mendHouse: BuiltRoom['mendHouse'] = () => {};
	const area = def.area === 'forest' ? 'forest' : 'village';
	/** A scorched state burns the whole room: ash floor, bare black trees, charred brush and stumps (QA P5). */
	const burnt = state.tell?.kind === 'scorched';
	/** What grows here, and how overgrown it is this far from the village. */
	const habitat: Habitat = { region: def.area === 'castle' ? 'village' : def.area, wild: wildness(roomId) };
	/** Indoor rooms get flagstones instead of grass. */
	const floor = INDOOR_ROOMS.has(roomId) ? 'stone' : burnt ? 'ash' : area;
	const seedOf = (key: string): number => seedFor(roomId, key);

	/**
	 * A kit piece standing on a solid footprint: the piece is the visual, the
	 * box collider stays the rule. Tall pieces carry the cutaway tag.
	 */
	const solidPiece = (r: Rect, h: number, piece: Group, cutaway: CutawaySide | null, name: string, filter?: number): Group => {
		piece.position.set(r.x, 0, r.z);
		piece.name = name;
		group.add(piece);
		piece.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			o.name = name;
			if (cutaway && h > 1.5) o.userData.cutaway = { side: cutaway };
		});
		collider(rapier.ColliderDesc.cuboid(r.w / 2, h / 2, r.d / 2), Layer.static, r.x, h / 2, r.z, 0, filter);
		return piece;
	};
	/** A block another piece draws: its collider only. */
	const solidCollider = (r: Rect, h: number, filter?: number): void => void collider(rapier.ColliderDesc.cuboid(r.w / 2, h / 2, r.d / 2), Layer.static, r.x, h / 2, r.z, 0, filter);

	// The river kit for a river room (#284): water, the bridge, the mill, willows and reeds over the same colliders.
	const river = def.area === 'river' ? (env.river ?? null) : null;
	const plan = floorPlan(def, state, record.stateId, river !== null);
	const { bridge, holes, planks, deepWater, shallows, cut } = plan;

	// Floor, with real holes where the state has gaps and under every plank (a plank is floor in its own rectangle).
	const { width, depth } = def.size;
	const slab = 0.5;
	const room: Rect = { x: 0, z: 0, w: width, d: depth };
	for (const r of subtractRects(room, [...holes, ...planks])) collider(rapier.ColliderDesc.cuboid(r.w / 2, slab / 2, r.d / 2), Layer.static, r.x, -slab / 2, r.z);
	/** Outdoors the floor is alive (#578): worn, mossy and muddy where it should be. Flagstones stay the kit's. */
	const ground = groundInput(def, state, plan, river !== null);
	const living = ground && buildLiving(ground, env.clippings ?? null);
	if (living) group.add(living.group);
	else for (const r of subtractRects(room, cut)) group.add(kit.ground(r, 'stone', seedOf('ground'), slab));
	if (river) buildRiver(river);
	/** Pits: earth walls dropping to black, faces inward only. Shallower near the camera side, so none shows under the low south wall (QA P3). */
	const buildPit = (g: Rect): void => {
		const pit = kit.pit({ w: g.w, d: g.d, depth: pitDepth(def, g), seed: seedOf(`pit:${g.x}:${g.z}`) });
		pit.position.set(g.x, 0, g.z);
		pit.name = 'pit';
		group.add(pit);
	};
	if (living && !river) buildStreams(living);
	if (!living) for (const g of holes) buildPit(g);
	const live = new Map<string, LivePlank>();
	for (const plank of planks) live.set(plankId(plank), buildPlank(plank));
	/** What the heir can fall through: the gaps, plus planks broken this visit. */
	const gaps: Rect[] = [];
	const refreshGaps = (): void => {
		gaps.length = 0;
		gaps.push(...holes);
		for (const p of planks) if (!live.has(plankId(p))) gaps.push({ x: p.x, z: p.z, w: p.w, d: p.d });
	};
	refreshGaps();
	// A relic dropped where the floor later gave way rests on a mound of the fallen
	// floor, level with the lip, instead of hanging over the dark (QA P2). Visual only:
	// the pit still drops the heir, and loot/ recovers the relic from the lip.
	for (const relic of lyingRelics(ctx.kingdom.get())) {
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

	if (def.area === 'forest' || def.area === 'river') {
		const woods = kit.woods({ w: width, d: depth, h: WALL_HEIGHT.north, seed: seedOf('woods'), burnt, ...habitat });
		woods.name = 'woods';
		woods.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			o.castShadow = false;
			o.userData.noCutaway = true;
		});
		group.add(woods);
	}

	// Boundary walls with door openings cut out.
	const landmarks = landmarkSpans();
	for (const side of ['north', 'south', 'east', 'west'] as const) {
		for (const span of wallSpans(def, side)) {
			const r = spanRect(def, side, span);
			const h = WALL_HEIGHT[side];
			const seed = seedOf(`wall:${side}:${r.x}:${r.z}`);
			// The river's banks are wooded like the forest's edge, not walled like the village.
			const wooded = area === 'forest' || river;
			// A stone wall's piece stops short of the south wall's outer face (#442); the collider doesn't.
			const v = wooded ? r : wallPieceRect(def, side, span);
			const piece = wooded ? kit.treeLine({ w: r.w, d: r.d, h, seed, burnt, ...habitat, side, landmark: landmarks.get(`${side}:${span.join()}`) }) : kit.yardWall({ w: v.w, d: v.d, h, seed, bare: side === 'east' || side === 'west' ? side : undefined, indoor: INDOOR_ROOMS.has(roomId) });
			solidPiece(r, h, piece, side, `wall:${side}`).position.z = v.z;
		}
	}

	/** The river's mill: a `wall` named `mill`. */
	const millBlock = river ? state.blocks.find((b) => b.kind === 'wall' && b.id === 'mill') : undefined;
	// Static blocks.
	for (const block of state.blocks) {
		switch (block.kind) {
			case 'gap':
				break;
			case 'water': {
				// Drawn whole, by buildRiver or buildStreams.
				if (living) break;
				const banks = kit.banks({ w: block.w, d: block.d, seed: seedOf(`water:${block.id ?? block.x}`) });
				banks.position.set(block.x, 0, block.z);
				group.add(banks);
				const water = mesh(new PlaneGeometry(block.w, block.d), mats.pool);
				water.rotation.x = -Math.PI / 2;
				water.position.set(block.x, 0.04, block.z);
				water.castShadow = false;
				water.name = 'water';
				water.userData.noCutaway = true;
				currents.push({ x: block.x, z: block.z, w: block.w, d: block.d, along: block.w >= block.d ? 'x' : 'z' });
				break;
			}
			case 'wall':
			case 'pillar':
				if (block.id === 'well') buildWell(block);
				// The kit bridge and mill draw their own rails and wheel: these blocks keep only their colliders.
				else if (bridge?.drawn.has(block.id ?? '') || (millBlock && block.id === 'mill-wheel')) solidCollider(block, block.h ?? 3, colliderFilter(block));
				else if (river && block === millBlock) buildMill(river, block);
				else solidPiece(block, block.h ?? 3, blockPiece(block), 'interior', `block:${block.id ?? block.kind}`, colliderFilter(block));
				break;
			case 'platform':
			case 'rubble':
			case 'tree': {
				const piece = solidPiece(block, block.h ?? (block.kind === 'tree' ? 3 : 0.6), blockPiece(block), 'interior', `block:${block.id ?? block.kind}`);
				if (block.kind === 'tree') trees.push({ piece, x: block.x, z: block.z, from: 0, until: 0 });
				break;
			}
		}
	}

	const pins: TellPin[] = [];
	/** The words for each changed room next door: at its door, or on the door's pin while that is up. Rooms this heir hasn't been in come first, then door order. */
	const signs: { tried: boolean; caption: Sprite | null; pin: TellPin | null }[] = [];
	/** This frame's pin points, one per pin, reused so the pin loop allocates nothing (#200). */
	const aims: (PinAt | null)[] = [];
	const pinTarget = new Vector3();
	/** Lit thresholds, hidden with the pins during cinematics. */
	const exitMarkers: Group[] = [];
	const boardArms: { door: DoorDef; tell: DoorTell }[] = [];
	const boardDoors = tellBoardDoors(def);
	const sealBroken = (id: string): boolean => RIVER_OPEN && ctx.kingdom.get().seals[id]?.broken === true;
	/** The seal a door waits on: its own `sealedBy`, or the one on the far side's matching door. */
	const sealOf = (door: DoorDef): string | null => door.sealedBy ?? ROOMS[door.to]?.doors.find((d) => d.id === door.toDoor)?.sealedBy ?? null;
	const blockedNow = (door: DoorDef): boolean =>
		doorBlocked(ROOMS, roomId, record.stateId, door.id, ctx.kingdom.room(door.to).stateId, { stateOf: (id) => ctx.kingdom.get().rooms[id]?.stateId ?? 'base', sealBroken });
	/** Per sealed door: open it live when its seal breaks. */
	const unsealers = new Map<string, () => boolean>();
	const slammers: ((shut: boolean, still: boolean) => void)[] = [];
	const readiers: (() => void)[] = [];
	const doors = def.doors.map((door) => buildDoor(door));
	if (def.tellBoard && boardArms.length) buildTellBoard(def.tellBoard, boardArms);
	const cleared = new Set(record.cleared);
	for (const prop of state.props) buildProp(prop);
	// Waystones wait for the river (RIVER_OPEN), like the door they lead towards.
	const stones = env.waystoneLit && RIVER_OPEN ? waystonesIn(roomId) : [];
	for (const stone of stones) buildWaystone(stone, env.waystoneLit!);
	// Mushrooms, fallen leaves and pebbles, kept off blocks, props, gaps and doorways.
	const avoid = [
		...state.blocks,
		...state.props.map((p) => ({ x: p.x, z: p.z, w: 1.6, d: 1.6 })),
		...stones.map((p) => ({ x: p.x, z: p.z, w: 1.8, d: 1.8 })),
		...(bridge ? [bridge.rect] : []),
		...def.doors.map((door) => {
			const at = doorPosition(def, door);
			return { x: at.x, z: at.z, w: 3, d: 3 };
		}),
	];
	if (floor !== 'stone') {
		const litter = kit.scatter({ w: width, d: depth, area, seed: seedOf('scatter'), avoid, burnt, grown: true });
		// A room that is mostly water may leave nowhere for a pebble.
		if (litter.geometry.getAttribute('position')) group.add(litter);
	}
	ctx.scene.add(group);

	/** Where this room's landmarks go, by side and span: the longest stretch of the north wall, then of the side walls. */
	function landmarkSpans(): Map<string, Landmark> {
		const out = new Map<string, Landmark>();
		const [first, second] = LANDMARKS[roomId] ?? [];
		for (const [landmark, sides] of [[first, ['north']], [second, ['west', 'east']]] as const) {
			const spans = sides.flatMap((side) => wallSpans(def, side).map((span) => ({ key: `${side}:${span.join()}`, length: span[1] - span[0] })));
			const longest = spans.sort((a, b) => b.length - a.length)[0];
			if (landmark && longest) out.set(longest.key, landmark);
		}
		return out;
	}

	/**
	 * The kit piece for a static block. Level teams name blocks for what they
	 * are (`tent-w`, `felled-log`, `campfire`), so the id picks the piece where
	 * it says what the block is, and kind, area and shape decide the rest.
	 */
	function blockPiece(block: BlockDef): Group {
		const id = block.id ?? '';
		const f = { w: block.w, d: block.d, h: block.h ?? (block.kind === 'tree' || block.kind === 'wall' || block.kind === 'pillar' ? 3 : 0.6), seed: seedOf(`block:${id || `${block.x}:${block.z}`}`), burnt };
		const thin = Math.min(block.w, block.d) < 1.2;
		const fromRiver = river && riverPiece(river, block, f);
		if (fromRiver) return fromRiver;
		const named = namedPiece(id);
		if (named === 'stump') return kit.stump({ seed: f.seed, burnt, w: Math.min(f.w, f.d), h: f.h });
		if (named === 'thicket') return kit.thicket({ ...f, ...habitat });
		if (named) return kit[named](f);
		switch (block.kind) {
			case 'wall':
				if (area === 'forest') return thin || f.h < 2 ? kit.thicket({ ...f, ...habitat }) : kit.outcrop(f);
				if (thin) return kit.stoneWall(f);
				return NEIGHBOURS[id] ? kit.neighbour({ ...f, kind: NEIGHBOURS[id] }) : kit.house(f);
			case 'pillar':
				return area === 'forest' ? kit.standingStone(f) : kit.column({ ...f, paired: framesDoor(id) });
			case 'platform':
				if (/step|plinth|altar/.test(id)) return kit.slab(f);
				return area === 'forest' && f.h <= 0.3 ? kit.planks(f) : kit.platform(f);
			case 'tree':
				return f.h < 2 ? kit.thicket({ ...f, ...habitat }) : kit.grove({ ...f, ...habitat, species: speciesNamed(id) ?? undefined });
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
		// The frame stands proud of both faces of the wall. Flush with either one, the two surfaces flicker as the camera moves (#435).
		const piece = kit.door({ w, low, depth: WALL_THICKNESS + 2 * FRAME_PROUD, seed: seedOf(`door:${door.id}`) });
		// The kit builds the frame 5 cm forward of its own origin; take that back out, then centre it on the wall.
		piece.frame.position.z = FRAME_PROUD - 0.05;
		local.add(piece.frame);
		if (!low) piece.frame.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: door.side }));

		if (def.area === 'village' && target?.area === 'forest') buildForestGate(local, w, door.side);

		// Threshold floor and a backstop just outside, so the opening never leads into the void.
		const out = SILL_DEPTH;
		const sill = sillRect(def, door);
		const along = door.side === 'north' || door.side === 'south';
		// Outdoors the sill is part of the living floor.
		if (!living) group.add(kit.ground(sill, 'stone', seedOf('ground'), slab));
		collider(rapier.ColliderDesc.cuboid(sill.w / 2, slab / 2, sill.d / 2), Layer.static, sill.x, -slab / 2, sill.z);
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

		const seal = sealOf(door);
		const visual: DoorVisual = { def: door, blocked: blockedNow(door), tell: null, seal, sealed: false };
		visual.sealed = showsSeal(RIVER_OPEN, visual.blocked, seal, sealBroken);

		/** What every shut door has: a collider in the opening, a cross where an open door has its light, and an answer when the heir presses E at it (#209). */
		const shut = (cross = buildBarredMarker(w, mats)): Barrier => {
			const c = collider(rapier.ColliderDesc.cuboid(along ? w / 2 : 0.2, 1.5, along ? 0.2 : w / 2), Layer.static, p.x, 1.5, p.z);
			local.add(cross);
			exitMarkers.push(cross);
			const at = { x: p.x + n.x * 0.9, y: 0, z: p.z + n.z * 0.9 };
			const off = ctx.entities.interactables.add({
				id: `${roomId}:door:${door.id}`,
				roomId,
				radius: 1.6,
				prompt: 'prompt.barred',
				position: () => at,
				enabled: () => true,
				interact: () => env.onBarred?.(door.id),
			});
			unregister.push(off);
			return {
				open() {
					removeCollider(c);
					cross.removeFromParent();
					exitMarkers.splice(exitMarkers.indexOf(cross), 1);
					off();
				},
			};
		};

		/** Crossed planks: barred by a room's state. */
		const barricade = (): Barrier => {
			for (const rz of [0.5, -0.5]) {
				const plank = kit.plank({ w: w + 0.5, seed: seedOf(`barricade:${door.id}:${rz}`) });
				plank.position.set(0, 1.1, 0.15 + rz * 0.05);
				plank.rotation.z = rz;
				local.add(plank);
			}
			return shut();
		};

		/**
		 * Held by a seal: a dressed stone slab filling the opening with the seal's
		 * rune ring on it, so it reads as something broken elsewhere, not a barricade
		 * to hit. When the seal breaks it sinks into the ground, after any cinematic,
		 * so the heir sees the way open.
		 */
		const sealBarrier = (): Barrier => {
			const h = low ? 1.3 : 2.9;
			const stone = new Group();
			stone.name = `door-seal:${door.id}`;
			local.add(stone);
			const slabStone = kit.sealSlab({ w: w + 0.3, h, seed: seedOf(`seal:${door.id}`) });
			slabStone.position.z = 0.05;
			stone.add(slabStone);
			const ring = new Group();
			ring.name = 'door-seal-rune';
			ring.position.set(0, h * 0.55, 0.27);
			stone.add(ring);
			ring.add(doorRune(h, mats));
			if (!low) stone.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: door.side }));
			const bars = shut();
			let opened = false;
			let sinkFrom: number | null = null;
			animators.push((t) => {
				if (!stone.parent) return;
				ring.scale.setScalar(1 + Math.sin(t * 2) * 0.06);
				if (!opened) return;
				if (sinkFrom === null) {
					if (env.inCinematic?.()) return;
					sinkFrom = t;
				}
				const k = Math.min(1, (t - sinkFrom) / SEAL_SINK_SECONDS);
				stone.position.y = -h * k * k;
				if (k < 1) return;
				stone.removeFromParent();
				stone.traverse((o) => o instanceof Mesh && !isShared(o.geometry) && o.geometry.dispose());
			});
			return {
				open() {
					opened = true;
					bars.open();
				},
			};
		};

		let barrier: Barrier | null = visual.blocked ? (visual.sealed ? sealBarrier() : barricade()) : null;

		// Tell for the room behind this door.
		if (target) {
			const behind = ctx.kingdom.room(door.to);
			const tell = target.states[behind.stateId]?.tell;
			if (behind.stateId !== 'base' && tell) {
				visual.tell = tell.kind;
				if (boardDoors.includes(door)) boardArms.push({ door, tell });
				const fresh = behind.changedInGeneration === ctx.kingdom.get().generation && behind.changedInGeneration > 0;
				const shown = buildTell(tell, mats, fresh, door.side);
				local.add(shown.group);
				const caption = (shown.group.getObjectByName('tell-caption') as Sprite | undefined) ?? null;
				const sign: (typeof signs)[number] = { tried: ctx.run.roomsVisited.includes(door.to), caption, pin: null };
				signs.push(sign);
				signs.sort((a, b) => Number(a.tried) - Number(b.tried));
				const halo = shown.group.getObjectByName('tell-halo');
				const captionHome = caption?.position.clone();
				const captionSpot = new Vector3();
				const icon = shown.group.getObjectByName('tell-icon-anchor');
				const iconHome = icon?.position.clone();
				// An heir who just came from that room knows how it is: no label until they have walked away from the door.
				let quiet = door.id === env.viaDoor;
				let lastT: number | null = null;
				animators.push((t) => {
					const dt = lastT === null ? 0 : t - lastT;
					lastT = t;
					shown.animate(t);
					if (nearDoor >= TELL_CAPTION_RANGE && nearDoor < Infinity) quiet = false;
					const away = quiet || (env.inCinematic?.() ?? false);
					if (icon) icon.visible = !away;
					if (halo?.visible) halo.lookAt(ctx.camera.position);
					// The icon steps off the heir too: at an east or west door it sat on an arriving heir's head (#241 review).
					if (icon && iconHome) placeClearOfHeir(icon, iconHome, heirAt, ctx.camera, dt, TELL_ICON_SIZE);
					if (!caption || !captionHome) return;
					caption.visible = !away && nearDoor < TELL_CAPTION_RANGE && !env.reading?.();
					if (!caption.visible) return;
					sizeCaption(caption, ctx.camera, pinFrame.height || ctx.overlay.clientHeight, ctx.settings.get().textScale);
					placeClearOfHeir(caption, slideIn(caption, captionHome, ctx.camera, captionSpot), heirAt, ctx.camera, dt);
				});
				// Off screen, the tell rides the screen edge, unless a signpost already points at it or the heir just came through it.
				const anchor = shown.group.getObjectByName('tell-icon-anchor');
				if (anchor && door.id !== env.viaDoor && !boardDoors.includes(door)) {
					const pin = buildTellPin(tell, mats, () => anchor.getWorldPosition(pinTarget), p);
					pin.group.name = `tell-pin:${door.id}`;
					group.add(pin.group);
					pins.push(pin);
					sign.pin = pin;
					animators.push(pin.animate);
				}
			}
		}

		/**
		 * Every open exit gets a lit threshold, and an edge arrow while it's off screen, except the
		 * door the heir just came through. A door with a tell pin already has its arrow.
		 */
		let exitLight: Group | null = null;
		const openExit = (): void => {
			const style = INDOOR_ROOMS.has(roomId) ? 'indoor' : area;
			// A changed room's tell owns the threshold: its flood or scorch marks stay uncovered (#199),
			// unless it leaves the floor bare (#204).
			const bare = visual.tell === null || BARE_THRESHOLD_TELLS.has(visual.tell);
			const marker = buildExitMarker(w, style, mats, seedOf(`exit:${door.id}`), bare);
			marker.group.name = `exit-marker:${door.id}`;
			local.add(marker.group);
			exitLight = marker.group;
			exitMarkers.push(marker.group);
			animators.push(marker.animate);
			const hasTellPin = pins.some((pin) => pin.group.name === `tell-pin:${door.id}`);
			if (door.id !== env.viaDoor && !hasTellPin) {
				const target = new Vector3();
				const pin = buildExitPin(mats, () => marker.anchor.getWorldPosition(target));
				pin.group.name = `exit-pin:${door.id}`;
				group.add(pin.group);
				pins.push(pin);
				animators.push(pin.animate);
			}
		};
		if (!visual.blocked) openExit();

		unsealers.set(door.id, () => {
			if (!visual.sealed || !barrier) return false;
			visual.sealed = false;
			barrier.open();
			visual.blocked = blockedNow(door);
			// Still barred by a room's state: the seal gives way to planks.
			barrier = visual.blocked ? barricade() : null;
			if (!visual.blocked) openExit();
			return true;
		});

		/** The planks of an ambush: they drop across an open door, and lift out when it is over. */
		let slam: { planks: Group; bars: Barrier } | null = null;
		/** What a slam puts up, made and drawn before it is wanted (`readyDoors`). */
		interface Slam {
			planks: Group;
			cross: Group;
		}
		let kept: Slam | null = null;
		const buildSlam = (): Slam => {
			const planks = new Group();
			for (const rz of [0.5, -0.5]) {
				const plank = kit.plank({ w: w + 0.5, seed: seedOf(`barricade:${door.id}:${rz}`) });
				plank.position.set(0, 1.1, 0.15 + rz * 0.05);
				plank.rotation.z = rz;
				planks.add(plank);
			}
			return { planks, cross: buildBarredMarker(w, mats) };
		};
		readiers.push(() => {
			if (kept || slam || visual.blocked) return;
			const made = (kept = buildSlam());
			// Drawn for two frames at no size, even off screen: a model goes to the graphics card the first time it is drawn.
			const waiting = new Group();
			waiting.name = `door-waiting:${door.id}`;
			waiting.scale.setScalar(0);
			waiting.add(made.planks, made.cross);
			waiting.traverse((o) => (o.frustumCulled = false));
			local.add(waiting);
			let frames = 0;
			animators.push(() => {
				if (++frames > 2) waiting.visible = false;
			});
		});
		slammers.push((shutIt, still) => {
			if (!shutIt) {
				if (!slam) return;
				slam.bars.open();
				const { planks } = slam;
				slam = null;
				if (still) planks.removeFromParent();
				else {
					// Each works loose, topples into the room and is gone.
					let from: number | null = null;
					animators.push((t) => {
						if (!planks.parent) return;
						from ??= t;
						const age = t - from;
						if (age > PLANK_FALL) return void planks.removeFromParent();
						planks.children.forEach((plank, i) => {
							const k = Math.max(0, Math.min(1, (age - i * 0.16) / 0.42));
							plank.position.y = 1.1 - 1.02 * k * k;
							plank.position.z = 0.15 + 0.75 * k * (i + 0.6);
							plank.rotation.x = (Math.PI / 2) * k * k;
							plank.scale.setScalar(Math.max(0.001, Math.min(1, (PLANK_FALL - age) * 4)));
						});
					});
				}
				visual.blocked = false;
				if (exitLight) exitLight.visible = true;
				return;
			}
			if (visual.blocked) return;
			const { planks, cross } = kept ?? buildSlam();
			kept = null;
			planks.name = `door-slam:${door.id}`;
			for (const part of [planks, cross]) part.traverse((o) => (o.frustumCulled = true));
			local.add(planks);
			slam = { planks, bars: shut(cross) };
			visual.blocked = true;
			if (exitLight) exitLight.visible = false;
			let from: number | null = null;
			animators.push((t) => {
				if (slam?.planks !== planks) return;
				from ??= t;
				const k = Math.min(1, (t - from) / SLAM_SECONDS);
				planks.position.y = SLAM_DROP * (1 - k * k);
			});
		});

		doorAnimators.push((player) => {
			nearDoor = player ? Math.hypot(player.x - p.x, player.z - p.z) : Infinity;
			const open = !visual.blocked && nearDoor < 3 ? 1 : 0;
			swing += (open - swing) * 0.25;
			hinge.rotation.y = swing * 1.4;
		});
		return visual;
	}

	/** Two trunks grown together in leaf, so the way into the forest reads from across the room. */
	function buildForestGate(local: Group, w: number, side: WallSide): void {
		const gate = kit.forestGate({ w, seed: seedOf('forest-gate') });
		gate.name = 'forest-gate';
		// Stood just inside the wall, so its top stays on screen behind a north door.
		gate.position.z = 0.5 - WALL_THICKNESS / 2;
		gate.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side }));
		local.add(gate);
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
		const water = mesh(wellWater({ r }), mats.water, well);
		water.position.y = h - 0.13;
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
		board.add(kit.signpost({ h: postH, seed: seedOf('tell-board') }));
		collider(rapier.ColliderDesc.cylinder(postH / 2, 0.12), Layer.static, at.x, postH / 2, at.z);
		arms.forEach(({ door, tell }, i) => {
			const target = doorPosition(def, door);
			const yaw = Math.atan2(target.x - at.x, target.z - at.z);
			const arm = new Group();
			arm.name = `tell-arm:${door.id}`;
			arm.position.y = postH - 0.25 - i * 0.5;
			arm.rotation.y = yaw;
			board.add(arm);
			arm.add(kit.signArm({ seed: seedOf(`arm:${door.id}`) }));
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
			case 'toll-post':
				buildTollPost(prop);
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
				obj.add(kit.pot({ seed: seedOf(prop.id), ...habitat }));
				c = collider(rapier.ColliderDesc.cylinder(0.37, 0.3), Layer.breakable, prop.x, 0.37, prop.z);
				radius = 0.4;
				height = 0.4;
				break;
			}
			case 'crate': {
				const crate = kit.crate({ seed: seedOf(prop.id), ...habitat });
				obj.add(crate);
				// Front and back, and on top, which is what the camera sees most of: across the lid, or along the rails of an open one.
				const split = new Group();
				split.visible = false;
				obj.add(split);
				for (const face of [-1, 1]) crackPath(split, CRATE_CRACK, face * 0.465, 0.06, true, 0.012);
				const tops = crate.userData.open ? [-1, 1].flatMap((face) => RAIL_CRACKS.map((points) => crackPath(split, points, face * 0.39, 0.055, true, 0.04))) : [crackPath(split, LID_CRACK, 0, 0.06, true, 0.04)];
				for (const top of tops) {
					top.position.y = 0.866;
					top.rotation.x = -Math.PI / 2;
				}
				cracks.push(split);
				c = collider(rapier.ColliderDesc.cuboid(0.425, 0.425, 0.425), Layer.breakable, prop.x, 0.425, prop.z, rot);
				radius = 0.5;
				height = 0.45;
				break;
			}
			case 'barrel': {
				obj.add(kit.barrel({ seed: seedOf(prop.id), ...habitat }));
				cracks.push(crackPath(obj, BARREL_CRACK, 0.39, 0.06, false, 0.05));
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
						const crack = crackPath(obj, LOG_CRACK, face * 0.36, 0.12, x < 0, 0.03);
						crack.position.set(x, 0.55, face * 0.36);
						crack.rotation.z = rz;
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
				const wall = kit.crackedWall({ loose: LOOSE_STONES, seed: seedOf(prop.id) });
				wall.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: 'interior' }));
				obj.add(wall);
				// The main crack is there from the start; each hit opens the next branch off it, on both faces.
				// They stand clear of the stones' faces.
				for (const face of [-1, 1]) crackPath(obj, CRACK_MAIN, face * 0.345, 0.13);
				for (const branch of CRACK_BRANCHES) for (const face of [-1, 1]) cracks.push(crackPath(obj, branch, face * 0.345, 0.09, false));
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
		const remains = kit.wallRemains({ seed: seedOf(prop.id) });
		remains.name = `remains:${prop.id}`;
		remains.position.set(prop.x, 0, prop.z);
		remains.rotation.y = rot;
		group.add(remains);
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
		if (big) {
			// The family's chest flies a banner, so it reads from across the square.
			const pole = kit.flagpole();
			pole.position.set(-w / 2 - 0.2, 0, -d / 2);
			obj.add(pole);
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
			piece.open(lidOpen);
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

	/**
	 * A weak plank: walkable deck over a gap with a dark split across it, until
	 * `block:break` drops it (W1-08's troll slam). The floor is cut away under it, and
	 * its pit is already there for when it goes.
	 */
	function buildPlank(block: BlockDef): LivePlank {
		const id = plankId(block);
		const piece = new Group();
		piece.name = `plank:${id}`;
		piece.position.set(block.x, 0, block.z);
		const c = collider(rapier.ColliderDesc.cuboid(block.w / 2, slab / 2, block.d / 2), Layer.static, block.x, -slab / 2, block.z);
		group.add(piece);
		if (river) {
			// Over the river: a weak deck board on the troll's bridge (dark, sagging, split), sound boards on a jetty
			// or footbridge. The water under it is already there for when it goes.
			const across = boardsAlongZ(block, [...holes, ...state.blocks.filter((b) => b.kind === 'water')]);
			const board = river.riverKit.deckPlank({ w: across ? block.d : block.w, d: across ? block.w : block.d, weak: !!bridge && meets(block, bridge.deck), seed: seedOf(`plank:${id}`), burnt });
			if (across) board.rotation.y = Math.PI / 2;
			piece.add(board);
			piece.traverse((o) => o instanceof Mesh && (o.userData.noCutaway = true));
			return { collider: c, piece };
		}
		if (!living) buildPit(block);
		// Boards span the short side, laid edge to edge along the long one, a split across every other.
		const across = block.w <= block.d;
		const span = across ? block.w : block.d;
		const run = across ? block.d : block.w;
		const n = Math.max(2, Math.round(run / 0.34));
		for (let i = 0; i < n; i++) {
			const board = new Group();
			board.add(kit.plank({ w: span + 0.2, h: 0.08, d: (run / n) * 0.9, seed: seedOf(`plank:${id}:${i}`) }));
			const t = -run / 2 + (i + 0.5) * (run / n);
			board.position.set(across ? 0 : t, -0.03, across ? t : 0);
			board.rotation.y = (across ? 0 : Math.PI / 2) + ((seedOf(`tilt:${id}:${i}`) % 7) - 3) * 0.012;
			piece.add(board);
			if (i % 2) continue;
			const split = mesh(crackShape([[-span * 0.3, 0], [-span * 0.08, 0.03], [span * 0.1, -0.02], [span * 0.3, 0.01]], 0.055, 0.02, seedOf(`split:${id}:${i}`)), mats.plankSplit, board);
			split.position.set(span * 0.08, 0.045, 0);
			split.rotation.set(-Math.PI / 2, 0, 0.15);
		}
		piece.traverse((o) => o instanceof Mesh && (o.userData.noCutaway = true));
		return { collider: c, piece };
	}

	/**
	 * The river's water and the troll's bridge. Every gap and plank is open water,
	 * joined where they touch so a channel has banks only where it meets dry ground;
	 * water blocks are shallows the heir wades through. Visual only: gaps still drop
	 * the heir and the shallows are still floor.
	 */
	function buildStreams({ ford }: Living): void {
		const water = (r: Rect, material: Material, y: number): void => {
			const surface = mesh(new PlaneGeometry(r.w, r.d).rotateX(-Math.PI / 2), material);
			surface.position.set(r.x, y, r.z);
			surface.castShadow = false;
			surface.name = 'water';
			surface.userData.noCutaway = true;
			currents.push({ x: r.x, z: r.z, w: r.w, d: r.d, along: r.w >= r.d ? 'x' : 'z' });
		};
		for (const r of deepWater) water(r, mats.channel, CHANNEL_LEVEL);
		for (const r of shallows) water(r, mats.brook, -SHALLOWS_DEPTH);
		if (!ford.length) return;
		const edge = mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(ford, 3)), mats.brook);
		edge.geometry.computeVertexNormals();
		edge.castShadow = false;
		edge.name = 'water:edge';
		edge.userData.noCutaway = true;
	}

	function buildRiver({ riverKit, pierRects, BRIDGE_WATER_DEPTH }: typeof RiverKit): void {
		/** Where the room ends the water runs on under the trees; everywhere else the floor draws its own banks. */
		const atWall = (r: Rect, { side }: RiverKit.WaterBank): boolean => {
			const sign = side === 'n' || side === 'w' ? -1 : 1;
			return side === 'n' || side === 's' ? sign * r.z + r.d / 2 > depth / 2 - 0.01 : sign * r.x + r.w / 2 > width / 2 - 0.01;
		};
		const water = (r: Rect, joined: Rect[], options: Partial<RiverKit.WaterOptions>): void => {
			const piece = riverKit.water({ w: r.w, d: r.d, seed: seedOf(`water:${r.x}:${r.z}`), banks: openBanks(r, joined).filter((b) => !living || atWall(r, b)), burnt, ...options });
			piece.group.position.set(r.x, 0, r.z);
			piece.group.name = 'water';
			group.add(piece.group);
			currents.push({ x: r.x, z: r.z, w: r.w, d: r.d, along: piece.along });
			for (const s of piece.stones) inWater.stones.push({ x: r.x + s.x, z: r.z + s.z, r: s.r });
		};
		// Under the bridge the river is deep, so the piers stand clear of it, and it runs across the deck.
		for (const r of deepWater) water(r, deepWater, bridge && overlaps(r, bridge.rect) ? { depth: BRIDGE_WATER_DEPTH, along: bridge.along === 'z' ? 'x' : 'z' } : {});
		const wet = [...shallows, ...deepWater];
		for (const r of shallows) water(r, wet, { shallow: true, depth: SHALLOWS_DEPTH, stones: 0.35 });
		if (living?.ford.length) group.add(riverKit.fordSurface(living.ford));
		if (!bridge) return;
		const { rect, along, condition, look, gaps, fills } = bridge;
		const z = along === 'z';
		const piece = riverKit.bridge({ w: z ? rect.w : rect.d, d: z ? rect.d : rect.w, condition: look, gaps, along, seed: seedOf('bridge'), burnt });
		piece.position.set(rect.x, 0, rect.z);
		piece.name = `bridge:${condition}`;
		for (const p of pierRects(z ? rect.w : rect.d, z ? rect.d : rect.w)) inWater.posts.push(z ? { x: rect.x + p.x, z: rect.z + p.z, w: p.w, d: p.d } : { x: rect.x + p.z, z: rect.z + p.x, w: p.d, d: p.w });
		group.add(piece);
		// Sound boards beside a gap or weak plank that doesn't span the deck.
		if (look === 'broken') {
			for (const f of fills) {
				const deck = riverKit.deckPlank({ w: z ? f.w : f.d, d: z ? f.d : f.w, seed: seedOf(`deck:${f.x}:${f.z}`), burnt });
				deck.position.set(f.x, 0, f.z);
				if (!z) deck.rotation.y = Math.PI / 2;
				piece.add(deck);
				deck.position.sub(piece.position);
			}
		}
		piece.traverse((o) => o instanceof Mesh && (o.userData.noCutaway = true));
	}

	/** The mill, turned so its wheel stands on the room's `mill-wheel` block, the wheel turning. */
	function buildMill({ riverKit }: typeof RiverKit, block: BlockDef): void {
		const wheelBlock = state.blocks.find((b) => b.id === 'mill-wheel') ?? null;
		const pose = millPose(block, wheelBlock);
		const h = block.h ?? 3;
		const mill = riverKit.mill({ w: pose.w, d: pose.d, h: h * 1.2, seed: seedOf('mill'), burnt });
		const turned = new Group();
		turned.rotation.y = pose.yaw;
		mill.group.scale.x = pose.mirror ? -1 : 1;
		turned.add(mill.group);
		solidPiece(block, h, turned, 'interior', 'block:mill');
		animators.push((t) => (mill.wheel.rotation.x = t * MILL_WHEEL_SPEED));
	}

	/**
	 * A river kit piece for a block, by kind and by what its id names (`willow-*`,
	 * `reeds-*`, `sandbar`, `boat`, `cairn`, `*-post`), or null for the shared kit.
	 * State teams name new blocks this way to get the piece they want.
	 */
	function riverPiece({ riverKit }: typeof RiverKit, block: BlockDef, f: { w: number; d: number; h: number; seed: number; burnt: boolean }): Group | null {
		switch (riverPieceFor(block)) {
			case 'reeds':
				return riverKit.reeds({ ...f, h: Math.max(1, f.h * 2) });
			case 'sandbar':
				return riverKit.sandbar(f);
			case 'boat':
			case 'capsized-boat': {
				const boat = riverKit.boat({ capsized: riverPieceFor(block) === 'capsized-boat', loose: block.id === BOAT_ID, seed: f.seed });
				if (f.w > f.d) boat.rotation.y = Math.PI / 2;
				return boat;
			}
			case 'cairn':
			case 'troll-cairn':
				return riverKit.cairn({ troll: riverPieceFor(block) === 'troll-cairn', seed: f.seed });
			case 'troll-club':
				return riverKit.trollClub();
			case 'campfire':
				// Nobody's until an heir lights it (#806).
				return kit.campfire({ ...f, cold: true });
			case 'log':
				return kit.log(f);
			case 'post':
				return kit.stump({ w: Math.max(0.3, Math.min(f.w, f.d)), h: f.h, seed: f.seed, burnt });
			case 'standing-stone':
				return kit.standingStone(f);
			case 'willow':
				if (Math.max(f.w, f.d) > 2.6) return riverKit.willows(f);
				return riverKit.willow({ height: 3.6 + (f.seed % 7) * 0.12, crown: Math.min(1.8, Math.max(1.1, Math.max(f.w, f.d))), seed: f.seed, burnt });
			case 'portcullis':
				return riverKit.portcullis(f);
			default:
				return null;
		}
	}

	/** The troll's toll post: guardian/ registers the "Pay" interactable at it (W2-04); this is the post and its collider. */
	function buildTollPost(prop: PropDef): void {
		if (!river) return;
		const post = river.riverKit.tollPost({ seed: seedOf(prop.id) });
		post.name = `toll-post:${prop.id}`;
		post.position.set(prop.x, 0, prop.z);
		post.rotation.y = prop.rotation ?? 0;
		group.add(post);
		collider(rapier.ColliderDesc.cylinder(0.95, 0.2), Layer.static, prop.x, 0.95, prop.z);
	}

	/**
	 * One of the waystone pair (D35): a standing stone with a carved rune ring.
	 * Dull until the forest seal breaks; lit, the rune glows and a pale shaft
	 * rises from it (value and shape, so it reads colour-safe), and E travels.
	 */
	function buildWaystone(stone: WaystoneDef, lit: (id: string) => boolean): void {
		const obj = new Group();
		obj.name = `waystone:${stone.id}`;
		obj.position.set(stone.x, 0, stone.z);
		group.add(obj);
		obj.add(kit.standingStone({ w: 0.9, d: 0.7, h: 2.2, seed: seedOf(`waystone:${stone.id}`) }));
		obj.traverse((o) => o instanceof Mesh && (o.userData.cutaway = { side: 'interior' }));
		const rune = mats.waystoneRune.clone();
		ownedMaterials.push(rune);
		const ring = new Group();
		ring.name = 'waystone-rune';
		ring.position.set(0, 1.35, 0.33);
		obj.add(ring);
		mesh(runeShape(0.26, 0.05, 0.42), rune, ring).castShadow = false;
		const shaftMat = new MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
		ownedMaterials.push(shaftMat);
		const shaft = new Mesh(new CylinderGeometry(0.35, 0.6, 4, 12, 1, true), shaftMat);
		shaft.name = 'waystone-shaft';
		shaft.position.y = 2;
		shaft.userData.noCutaway = true;
		shaft.visible = false;
		obj.add(shaft);
		collider(rapier.ColliderDesc.cylinder(1.1, 0.5), Layer.static, stone.x, 1.1, stone.z);
		const isLit = () => lit(stone.id);
		let glow = isLit() ? 1 : 0;
		animators.push((t) => {
			glow += ((isLit() ? 1 : 0) - glow) * 0.06;
			rune.emissiveIntensity = glow * (1.4 + Math.sin(t * 2.4) * 0.3);
			shaft.visible = glow > 0.02;
			shaftMat.opacity = glow * (0.22 + Math.sin(t * 1.3) * 0.05);
			shaft.rotation.y = t * 0.4;
		});
		const at = { x: stone.x, y: 0, z: stone.z };
		unregister.push(
			ctx.entities.interactables.add({
				id: `${roomId}:waystone:${stone.id}`,
				roomId,
				radius: 1.7,
				get prompt() {
					return `prompt.waystone.${env.waystoneTo?.(stone.id) ?? stone.to[0]}`;
				},
				// Shown, not only read out: nothing else says where a stone leads (#334).
				labelled: true,
				position: () => at,
				enabled: () => isLit() && !!env.waystoneTo?.(stone.id),
				interact: () => {
					const to = env.waystoneTo?.(stone.id);
					if (to) env.onWaystone?.(stone.id, to);
				},
			}),
		);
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
		const holder = solidPiece({ x: prop.x, z: prop.z, w: f.w, d: f.d }, f.h, new Group(), null, 'house');
		const sign = kit.coinSign();
		group.add(sign);
		mendHouse = (step, lit, next) => {
			sign.visible = next !== null;
			if (next) sign.position.set(signSpot(next).x, 0, signSpot(next).z);
			holder.clear();
			const piece = kit.house(f, step as Mended);
			piece.traverse((o) => {
				if (!(o instanceof Mesh)) return;
				o.name = 'house';
				o.userData.cutaway = { side: 'interior' };
			});
			holder.add(piece);
			const lights = piece.userData.lights as HouseLights;
			holder.add(homeLights(lights, lit));
			// An heir who came home for good left them on the step (#618).
			if (!ctx.kingdom.get().history.some((h) => h.cause === 'banked')) return;
			const pair = kit.boots();
			pair.position.set(lights.lantern[0] - 0.48, 0.32, f.d / 2 + 0.14);
			pair.rotation.y = 0.2;
			holder.add(pair);
		};
		const given = ctx.kingdom.get().given ?? 0;
		mendHouse(projectStep(given, 'house'), projectStep(given, 'house') === 3 ? 4 : 0, nextProject(given)?.id ?? null);
		// Left for the last heir while the family's latest loss is a death, as story/'s `place.home` line says (#666).
		if (ctx.kingdom.get().history.at(-1)?.cause !== 'died') return;
		const flowers = kit.doorstepFlowers();
		flowers.position.set(prop.x + DOORSTEP.x, DOORSTEP.y, prop.z + DOORSTEP.z);
		group.add(flowers);
	}

	/**
	 * Where hud/ and the minimap sit, for the pins: re-read from the DOM only after one of them, or
	 * the overlay, changes size or the minimap shows or hides, since reading boxes every frame can
	 * force a layout (#200).
	 */
	let hudLayoutDirty = true;
	let pinBottom: number = PIN_EDGE.bottom;
	let exitBottom: number = PIN_EDGE.bottom;
	let pinAvoid: ScreenBox | null = null;
	/** The hearts, the coins, the touch menu buttons and the generation: an exit arrow steps off them. */
	let corners: ScreenBox[] = [];
	const pinFrame = { width: 0, height: 0 };
	/** Which side of the heir each exit arrow stood on last. */
	const pinSides: number[] = [];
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
		const corner = ctx.overlay.querySelectorAll('.hud-tl > *, .hud-tr, .touch-menu-button');
		corner.forEach((el) => watch(el));
		if (!hudLayoutDirty && resizes && shows) return;
		hudLayoutDirty = false;
		pinBottom = hudBottomBand(stack);
		exitBottom = hudBottomBand(stack, EXIT_BAND_MIN);
		pinAvoid = minimapBox(map);
		corners = [...corner].map(screenBox).filter((b) => b !== null);
		pinFrame.width = ctx.overlay.clientWidth;
		pinFrame.height = ctx.overlay.clientHeight;
	}

	/**
	 * The bottom band for edge pins: just above the top of hud/'s bottom stack (captions, notes,
	 * the controls hint), read from the DOM since its height in screen units changes with the
	 * window size (#249 review).
	 */
	function hudBottomBand(stack: Element | null, min?: number): number {
		if (!stack) return bottomBand(null, 0);
		const frame = ctx.overlay.getBoundingClientRect();
		const top = stack.getBoundingClientRect().top - frame.top;
		return bottomBand(top, frame.height, min);
	}

	/** `el`'s box on screen, normalised, or null when it isn't drawn. */
	function screenBox(el: Element): ScreenBox | null {
		const b = el.getBoundingClientRect();
		if (b.width === 0 || b.height === 0) return null;
		const f = ctx.overlay.getBoundingClientRect();
		const nx = (px: number) => (2 * (px - f.left)) / f.width - 1;
		const ny = (py: number) => 1 - (2 * (py - f.top)) / f.height;
		return { x0: nx(b.left), x1: nx(b.right), y0: ny(b.bottom), y1: ny(b.top) };
	}

	const banks = living ? living.shore.filter((l) => l.over === 'ground') : currents.flatMap((r) =>
		openBanks(r, currents).map((b) => {
			const ns = b.side === 'n' || b.side === 's';
			const edge = ((b.side === 'n' || b.side === 'w' ? -1 : 1) * (ns ? r.d : r.w)) / 2;
			return ns ? { x0: r.x + b.from, x1: r.x + b.to, z0: r.z + edge, z1: r.z + edge } : { x0: r.x + edge, x1: r.x + edge, z0: r.z + b.from, z1: r.z + b.to };
		}),
	);
	// Reeds and willows stand in it on stems too thin to part it, and Minnow's boat leaves.
	const standing = state.blocks.filter((b) => b.id !== BOAT_ID && !['reeds', 'willow'].includes(riverPieceFor(b) ?? '') && ['wall', 'pillar', 'rubble', 'platform', 'tree'].includes(b.kind) && !bridge?.drawn.has(b.id ?? '') && currents.some((r) => overlaps(r, b)));
	const water = currents.length ? stream({ w: width, d: depth, water: currents, banks, posts: [...inWater.posts, ...standing], stones: inWater.stones }) : null;
	let goal: { pin: GoalPin; doorId: string | null; spawn: boolean } | null = null;
	let goalAt: { x: number; y: number; edge: boolean } | null = null;
	/** The chest left shut, until `until` on this room's clock; it starts on the first frame drawn. */
	let chest: { pin: GoalPin; until: number | null } | null = null;
	let goalBoxes: ScreenBox[] = [];
	let goalBoxesAt = -Infinity;
	/** The screen's height in pixels, read with the boxes. */
	let goalFrame = 0;

	/** Everything on the HUD the star keeps clear of. Read a few times a second, and only while it or a guardian's choice is up. */
	function readGoalBoxes(): void {
		if (now - goalBoxesAt < 0.25) return;
		goalBoxesAt = now;
		goalFrame = ctx.overlay.clientHeight;
		goalBoxes = [...ctx.overlay.querySelectorAll('.hud-tl > *, .hud-tr, .hud-guardian > *, .hud-toasts > *, .minimap[data-visible="true"], .touch-menu-button, .touch-button, .touch-rest')].map(screenBox).filter((b) => b !== null);
	}

	let foe: { pin: GoalPin; now: () => Opponent | null; target: { x: number; y: number; z: number } } | null = null;
	let foeAt: { x: number; y: number; edge: boolean } | null = null;

	/** Everything another mark keeps off: the HUD, and the door pins as they were placed. */
	function taken(): ScreenBox[] {
		readGoalBoxes();
		const boxes = [...goalBoxes];
		for (const at of [...aims, foeAt]) if (at) boxes.push({ x0: at.x - 0.05, x1: at.x + 0.05, y0: at.y - 0.06, y1: at.y + 0.06 });
		return boxes;
	}

	/** Room round an exit arrow, in pixels: at a slant it is a few wider than its size, and it bobs. */
	const ARROW_GAP = 9;

	const isExitPin = (pin: TellPin) => pin.group.name.startsWith('exit-pin');

	/** The speech bubbles on screen. They move with the camera, so their boxes are read every frame one is up. */
	const bubbles = (): ScreenBox[] => [...ctx.overlay.querySelectorAll('.hud-bark[data-anchor="world"]')].map(screenBox).filter((b) => b !== null);

	/**
	 * An exit arrow under the HUD's corners or the heir steps to one side, or on along the edge to the next clear spot:
	 * it goes only when there is none. One under a speech bubble goes.
	 */
	function clearArrows(player: { x: number; z: number } | null): void {
		if (!pinFrame.width || !aims.some(Boolean)) return;
		const px = exitPinSize(pinFrame.height) / 2 + ARROW_GAP;
		const half = { x: (2 * px) / pinFrame.width, y: (2 * px) / pinFrame.height };
		const heir = player && screenBoxOf(ctx.camera, player, HEIR_HALF_WIDTH, HEIR_HEIGHT);
		for (let i = 0; i < pins.length; i++) {
			const at = aims[i];
			if (!at || !isExitPin(pins[i]!)) continue;
			const onHeir = !!heir && sitsOn(at, half, heir);
			const under = onHeir ? heir : corners.find((b) => sitsOn(at, half, b));
			if (!onHeir) pinSides[i] = 0;
			if (!under) continue;
			readGoalBoxes();
			const free = (p: PinAt) =>
				!(heir && sitsOn(p, half, heir)) &&
				!corners.some((b) => sitsOn(p, half, b)) &&
				!aims.some((o, j) => o && j !== i && Math.abs(o.x - p.x) < half.x * 2 && Math.abs(o.y - p.y) < half.y * 2);
			const clear = (p: PinAt) => free(p) && !goalBoxes.some((b) => sitsOn(p, half, b));
			const slide = (ok: (p: PinAt) => boolean) => nextClear(at, exitBottom, pinFrame.width / pinFrame.height, ok);
			const moved = besideHeir(at, under, half, pinSides[i] ?? 0, clear);
			if (onHeir) pinSides[i] = moved?.side ?? 0;
			// At 200% text the controls lesson covers most of a small screen: then only the corners and the heir count.
			aims[i] = moved?.at ?? slide(clear) ?? slide(free);
		}
		const said = bubbles();
		if (said.length) for (let i = 0; i < pins.length; i++) if (aims[i] && isExitPin(pins[i]!) && said.some((b) => sitsOn(aims[i]!, half, b))) aims[i] = null;
	}

	/** A guardian out of the picture has its mark at the edge; in it, it needs none. */
	function drawFoe(hide: boolean, bottom: number): void {
		foeAt = null;
		if (!foe) return;
		const at = hide ? null : foe.now();
		if (at) {
			mats.foePin.color.setHex(at.windingUp ? FOE_COLOUR.windingUp : FOE_COLOUR.calm);
			foe.target.x = at.x;
			foe.target.z = at.z;
			const aim = foe.pin.aim(ctx.camera);
			if (aim.edge) foeAt = clearSpot(aim, taken(), bottom, FOE_INSET);
		}
		foe.pin.group.scale.setScalar(foeSize(goalFrame, at?.windingUp ?? false));
		foe.pin.place(foeAt, ctx.camera);
	}

	/** Over the door the heir came in by, or at the edge with an arrow to it. */
	function drawChest(t: number, hide: boolean, bottom: number): void {
		if (!chest) return;
		if (hide) return chest.pin.place(null, ctx.camera);
		chest.until ??= t + CHEST_PIN_SECONDS;
		const at = clearSpot(chest.pin.aim(ctx.camera), taken(), bottom);
		if (t >= chest.until) {
			chest.pin.dispose();
			chest = null;
			return;
		}
		chest.pin.animate(t);
		// It grows in and shrinks away.
		const age = CHEST_PIN_SECONDS - (chest.until - t);
		chest.pin.group.scale.setScalar(Math.min(1, age / CHEST_PIN_EASE, (chest.until - t) / CHEST_PIN_EASE) * foeSize(pinFrame.height || ctx.overlay.clientHeight, false));
		chest.pin.place(at, ctx.camera);
	}

	/** Drawn last, so it steps round the other pins rather than moving them. */
	function drawGoal(hide: boolean, bottom: number): void {
		goalAt = null;
		if (!goal) return;
		// The star over a guardian gives way to its own mark.
		if (!hide && !(goal.spawn && foeAt)) {
			goalAt = clearSpot(goal.pin.aim(ctx.camera), taken(), bottom);
		}
		goal.pin.place(goalAt, ctx.camera);
	}

	/** The minimap's box on screen, normalised, while settings/ shows it, so the top-right pins keep clear (#249 review). */
	function minimapBox(map: HTMLElement | null): ScreenBox | null {
		// It fades out with opacity but stays laid out, so its box is only in the way while shown.
		if (!map || map.dataset.visible !== 'true') return null;
		return screenBox(map);
	}

	return {
		group,
		doors,
		gaps,
		dry: (x, z) => inRect({ x, z }, room) && !gaps.some((g) => inRect({ x, z }, g)) && !state.blocks.some((b) => b.kind === 'water' && inRect({ x, z }, b)),
		living,
		stream: water,
		tellBoard: def.tellBoard ? boardArms.map((a) => a.door.id) : [],
		breakables: () => [...liveBreakables],
		planks: () => [...live.keys()],
		waystones: stones.map((w) => w.id),
		breakPlank(id) {
			const plank = live.get(id);
			const block = planks.find((b) => plankId(b) === id);
			if (!plank || !block) return null;
			live.delete(id);
			removeCollider(plank.collider);
			refreshGaps();
			// It tumbles into the dark and is gone.
			const { piece } = plank;
			const spin = seedOf(id) % 2 ? 1 : -1;
			let from: number | null = null;
			animators.push((t) => {
				if (!piece.parent) return;
				from ??= t;
				const age = t - from;
				piece.position.y = -2.5 * age * age;
				piece.rotation.set(spin * age * 1.2, 0, spin * age * 2);
				if (age < PLANK_FALL_SECONDS) return;
				piece.removeFromParent();
				piece.traverse((o) => o instanceof Mesh && !isShared(o.geometry) && o.geometry.dispose());
			});
			return { x: block.x, y: 0, z: block.z };
		},
		readyDoors() {
			for (const ready of readiers) ready();
		},
		shutDoors(shut, still = false) {
			for (const slam of slammers) slam(shut, still);
		},
		unseal(sealId) {
			return doors.filter((d) => d.seal === sealId && unsealers.get(d.def.id)?.()).map((d) => d.def.id);
		},
		point(target) {
			goal?.pin.dispose();
			goal = null;
			if (!target) return;
			const door = 'doorId' in target ? def.doors.find((d) => d.id === target.doorId) : undefined;
			const prop = 'propId' in target ? state.props.find((p) => p.id === target.propId) : undefined;
			const spawn = 'spawnId' in target ? state.spawns.find((s) => s.id === target.spawnId) : undefined;
			const at = door ? doorPosition(def, door) : (prop ?? spawn);
			if (!at) return;
			goal = { pin: buildGoalPin(mats, { x: at.x, y: door ? 1.8 : spawn ? 4.2 : 2.8, z: at.z }), doorId: door?.id ?? null, spawn: spawn !== undefined };
			group.add(goal.pin.group);
			goalBoxesAt = -Infinity;
		},
		mendHouse: (step, lit, next) => mendHouse(step, lit, next),
		remind(doorId) {
			const door = def.doors.find((d) => d.id === doorId);
			if (!door || chest) return;
			const at = doorPosition(def, door);
			chest = { pin: buildGoalPin(mats, { x: at.x, y: 2.2, z: at.z }, 'chest'), until: null };
			group.add(chest.pin.group);
		},
		oppose(now) {
			foe?.pin.dispose();
			foe = foeAt = null;
			if (!now) return;
			// Aimed at its chest: with that in the picture, enough of it is.
			const target = { x: 0, y: 1.8, z: 0 };
			foe = { pin: buildGoalPin(mats, target, 'horns'), now, target };
			group.add(foe.pin.group);
			goalBoxesAt = -Infinity;
		},
		shakeTrees(x, z, seconds) {
			for (const tree of trees) if (Math.hypot(tree.x - x, tree.z - z) < SHAKE_REACH) Object.assign(tree, { from: now, until: now + seconds });
		},
		pointer: () => goalAt,
		animate(t, player) {
			now = t;
			heirAt = player;
			// Captions and pins project through the camera; bring it up to date even when nothing renders.
			ctx.camera.updateMatrixWorld();
			for (const a of doorAnimators) a(player);
			for (const a of animators) a(t);
			const hide = env.inCinematic?.() ?? false;
			const choosing = env.choosing?.() ?? false;
			for (const m of exitMarkers) m.visible = !hide;
			if (pins.length) {
				readHudLayout();
				const bottom = pinBottom;
				// Each pin's point is its own and rewritten every frame, so spread them in place (#200).
				aims.length = pins.length;
				for (let i = 0; i < pins.length; i++) {
					// The star stands in for the plain arrow to the same door, while there is a star.
					const starred = !choosing && goal?.doorId && pins[i]!.group.name === `exit-pin:${goal.doorId}`;
					aims[i] = hide || starred || env.hunted?.() ? null : pins[i]!.aim(ctx.camera, isExitPin(pins[i]!) ? exitBottom : bottom);
				}
				keepClear(spreadPins(aims, bottom, true), pinAvoid, true);
				if (choosing) {
					readGoalBoxes();
					for (let i = 0; i < pins.length; i++) if (goalBoxes.some((b) => aims[i] && covers(aims[i]!, b))) aims[i] = null;
				}
				// An arrow under an enemy's name would be half hidden by it, and make both hard to read.
				const name = nameplateBox(ctx.camera);
				if (name) for (let i = 0; i < pins.length; i++) if (aims[i] && covers(aims[i]!, name)) aims[i] = null;
				clearArrows(player);
				const { textScale } = ctx.settings.get();
				for (let i = 0; i < pins.length; i++) pins[i]!.place(aims[i] ?? null, ctx.camera, pinFrame.height, textScale);
			}
			// One set of words for each door, and none on another's.
			const said: ScreenBox[] = [];
			for (const { caption, pin } of signs) {
				const pinned = pin?.yieldTo?.(said) ?? false;
				if (caption?.visible) caption.visible = !pinned && joins(captionBox(caption, ctx.camera), said);
			}
			goal?.pin.animate(t);
			const bottom = pins.length ? pinBottom : PIN_EDGE.bottom;
			foe?.pin.animate(t);
			drawFoe(hide || choosing, bottom);
			drawChest(t, hide || choosing, bottom);
			drawGoal(hide || choosing, bottom);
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
			living?.dispose();
			water?.dispose();
		},
	};
}

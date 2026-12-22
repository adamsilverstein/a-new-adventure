import { runeShape } from '@art/kit/index';
import { applyLighting, buildHeir, createLights, kit, type LightingArea, lookFor } from '@art/index';
import { createCritterView, createEnemyView, type EnemyView } from '../../src/systems/enemies/views';
import type { BrainState } from '../../src/systems/guardian/brain';
import { kitBody } from '../../src/systems/guardian/troll-kit-body';
import type { TrollState } from '../../src/systems/guardian/troll';
import { createGuardianView } from '../../src/systems/guardian/views';
import * as riverModule from '@art/kit/river/index';
import { buildExitMarker, type ExitStyle } from '../../src/systems/world/exit-markers';
import { createMaterials } from '../../src/systems/world/materials';
import type { DoorTell } from '../../src/systems/world/rooms';
import { buildTell } from '../../src/systems/world/tells';
import { buildNpcView } from '../../src/systems/story/npcs';
import { StashScene } from '../../src/systems/generation/stash-scene';
import { PouchSack, RelicMarker } from '../../src/systems/loot/visuals';
import { riverKit, BRIDGE_WATER_DEPTH, type BridgeCondition, type TrollPose } from '@art/kit/river/index';
import { bladeGeometry, coinGeometry, shardGeometries } from '@art/loot';
import { Box3, type BufferGeometry, Group, Mesh, MeshStandardMaterial, NeutralToneMapping, type Object3D, PerspectiveCamera, Scene, Sphere, Vector3, WebGLRenderer } from 'three';

/**
 * Contact-sheet viewer for the environment kit: one piece at a time on a
 * patch of ground, under the game's lights, seen at the game camera's pitch.
 * Driven by scripts/kit.mjs.
 */
const container = document.getElementById('view')!;
const scene = new Scene();
createLights(scene);
const camera = new PerspectiveCamera(40, 1, 0.05, 200);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.toneMapping = NeutralToneMapping;
container.appendChild(renderer.domElement);

type Area = 'village' | 'forest';
const PIECES: Record<string, (area: Area) => Object3D> = {
	house: () => kit.house({ w: 7, d: 5, h: 3.5, seed: 3 }),
	'thatched house': () => kit.house({ w: 10, d: 5, h: 3.5, seed: 33 }),
	'stone wall': () => kit.stoneWall({ w: 6, d: 0.5, h: 3, seed: 2 }),
	'low wall': () => kit.stoneWall({ w: 6, d: 0.5, h: 0.6, seed: 4 }),
	column: () => kit.column({ w: 0.8, d: 0.8, h: 2.4 }),
	platform: () => kit.platform({ w: 3, d: 2, h: 0.6 }),
	hurdle: () => kit.platform({ w: 0.6, d: 2.4, h: 1 }),
	fence: () => kit.fence({ w: 4, d: 0.3, h: 0.8 }),
	pot: () => kit.pot(),
	crate: () => kit.crate(),
	barrel: () => kit.barrel(),
	chest: () => kit.chest().group,
	'family chest': () => {
		const c = kit.chest({ family: true });
		const b = kit.banner();
		b.position.set(-0.3, 1.95, -0.42);
		c.group.add(b);
		return c.group;
	},
	bank: () => kit.bank(),
	well: () => kit.well({ r: 1, h: 1 }),
	door: () => {
		const g = new Group();
		const d = kit.door({ w: 2 });
		g.add(d.frame, d.leaf);
		d.leaf.position.set(-1, 0, -0.25);
		d.leaf.rotation.y = 0.6;
		return g;
	},
	signpost: () => {
		const g = new Group();
		const arm = kit.signArm();
		arm.position.y = 2.1;
		arm.rotation.y = 1.2;
		g.add(kit.signpost({ h: 2.4 }), arm);
		return g;
	},
	'cracked wall': () => kit.crackedWall({ loose: [[-0.85, 1.95, 0.5, 0.3, 0.12], [0.85, 1.35, 0.45, 0.28, -0.18], [-0.55, 0.65, 0.5, 0.3, -0.08]] }),
	'wall remains': () => kit.wallRemains(),
	'seal slab': () => kit.sealSlab({ w: 2.3, h: 2.9 }),
	'forest gate': () => kit.forestGate({ w: 2 }),
	plank: () => {
		const g = kit.plank({ w: 2.4 });
		g.position.y = 0.5;
		return g;
	},
	tent: () => kit.tent({ w: 2.6, d: 2.2, h: 2, seed: 1 }),
	stall: () => kit.stall({ w: 3, d: 1.2, h: 0.9, seed: 2 }),
	'stone step': () => kit.slab({ w: 2.4, d: 0.8, h: 0.5 }),
	shelf: () => kit.shelf({ w: 0.6, d: 4, h: 2 }),
	trough: () => kit.trough({ w: 2, d: 0.7, h: 0.6 }),
	tree: () => kit.tree({ height: 4.2, seed: 2 }),
	pine: () => kit.tree({ height: 4.5, pine: true, seed: 5 }),
	grove: (a) => kit.grove({ w: 6, d: 3, h: 3, seed: 7 }, a),
	'tree line': () => kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 3 }),
	hedge: () => kit.treeLine({ w: 6, d: 0.5, h: 0.6, seed: 4 }),
	bramble: () => kit.bramble({ seed: 3 }),
	rock: (a) => kit.rock({ w: 1.2, d: 1, h: 0.8, seed: 2 }, a),
	'rock pile': (a) => kit.rockPile({ w: 2, d: 1.5, h: 0.6, seed: 3 }, a),
	stump: () => kit.stump(),
	'stump burnt': () => kit.stump({ burnt: true, seed: 2 }),
	thicket: () => kit.thicket({ w: 5, d: 3, h: 1.6, seed: 2 }),
	'felled log': () => kit.log({ w: 5, d: 1.2, h: 1.1, seed: 2 }),
	campfire: () => kit.campfire({ w: 1.2, d: 1.2, h: 0.3 }),
	woodpile: () => kit.woodpile({ w: 2, d: 1, h: 0.8 }),
	'rotten log': () => kit.rottenLog(),
	'standing stone': () => kit.standingStone({ w: 0.9, d: 0.9, h: 2.8, seed: 3 }),
	outcrop: () => kit.outcrop({ w: 4, d: 3, h: 2.5, seed: 2 }),
	planks: () => kit.planks({ w: 1.2, d: 4, h: 0.15 }),
	'stream banks': () => kit.banks({ w: 1.5, d: 5, seed: 2 }),
	shrine: () => kit.shrine().group,
	'stash chest': () => kit.stashChest(),
	'seal stone': () => kit.sealStone().group,
	'loose stones': () =>
		kit.stones({
			at: [
				[-0.6, 0.12, 0.6, 0.35],
				[0.3, 0.16, 0.9, 0.45],
				[0.8, 0.1, 0.4, 0.3],
				[-0.1, 0.09, 1.5, 0.25],
			],
			seed: 11,
		}),
	pit: () => {
		const g = new Group();
		g.add(kit.pit({ w: 3, d: 2 }));
		return g;
	},
};

/** River pieces (#266), shot with `KIT_SET=river`. Pieces that sit below the floor cut a hole in the ground. */
const HOLES: Record<string, { w: number; d: number }> = {};
const RIVER: Record<string, (area: Area) => Object3D> = {
	'river water': () => riverKit.water({ w: 6, d: 3, seed: 2 }).group,
	'ford water': () => riverKit.water({ w: 4, d: 3, shallow: true, seed: 3 }).group,
	'burnt water': () => riverKit.water({ w: 4, d: 3, burnt: true, seed: 4 }).group,
	sandbar: () => riverKit.sandbar({ w: 3, d: 2, seed: 2 }),
	reeds: () => riverKit.reeds({ w: 3, d: 1.5, seed: 2 }),
	'reeds burnt': () => riverKit.reeds({ w: 3, d: 1.5, seed: 2, burnt: true }),
	willow: () => riverKit.willow({ seed: 2 }),
	'willow burnt': () => riverKit.willow({ seed: 2, burnt: true }),
	willows: () => riverKit.willows({ w: 6, d: 2, h: 3, seed: 3 }),
	mill: () => riverKit.mill({ seed: 2 }).group,
	'mill burnt': () => riverKit.mill({ seed: 2, burnt: true }).group,
	'bridge broken': () => bridgeScene('broken'),
	'bridge mended': () => bridgeScene('mended'),
	'bridge fallen': () => bridgeScene('fallen'),
	'weak plank': () => {
		const g = new Group();
		const a = riverKit.deckPlank({ w: 3, d: 1, seed: 1 });
		const b = riverKit.deckPlank({ w: 3, d: 0.64, weak: true, seed: 2 });
		const c = riverKit.deckPlank({ w: 3, d: 1, seed: 3 });
		a.position.z = -0.82;
		c.position.z = 0.82;
		g.add(a, b, c);
		g.position.y = 0.3;
		return g;
	},
	troll: () => withHeir(trollIn('idle')),
	'troll heave': () => trollIn('heave'),
	'troll slam': () => trollIn('slam'),
	'troll stuck': () => trollIn('stuck'),
	'troll lob': () => {
		const t = trollIn('lob');
		const b = riverKit.boulder({ seed: 2 });
		b.position.set(0.78, 4.0, 0.6);
		t.add(b);
		return t;
	},
	'troll sweep': () => trollIn('sweep'),
	'troll sit': () => trollIn('sit'),
	'troll fall': () => trollIn('fall'),
	'toll post': () => riverKit.tollPost({ seed: 2 }),
	cairn: () => riverKit.cairn({ seed: 2 }),
	'troll cairn': () => riverKit.cairn({ troll: true, seed: 3 }),
	boat: () => riverKit.boat({ seed: 2 }),
	'capsized boat': () => riverKit.boat({ capsized: true, seed: 2 }),
	'reed caster': () => withHeir(riverKit.reedCaster({ seed: 2 }).group),
	'river bank': () => {
		const g = new Group();
		g.add(riverKit.water({ w: 12, d: 3.5, seed: 5 }).group);
		const near = riverKit.reeds({ w: 4, d: 1, seed: 6 });
		near.position.set(-3, 0, 2.4);
		const far = riverKit.willows({ w: 7, d: 1.6, h: 3, seed: 7 });
		far.position.set(1.5, 0, -3);
		const m = riverKit.mill({ w: 4, d: 3.2, h: 3.2, seed: 3 }).group;
		m.position.set(-4.6, 0, -3.6);
		const c = riverKit.reedCaster({ seed: 4 }).group;
		const isle = riverKit.sandbar({ w: 2.2, d: 1.4, seed: 4 });
		isle.position.set(3, -0.2, 0);
		c.position.set(3, 0.05, 0);
		g.add(near, far, m, isle, c);
		return g;
	},
};
HOLES['river water'] = { w: 6, d: 3 };
HOLES['ford water'] = { w: 4, d: 3 };
HOLES['burnt water'] = { w: 4, d: 3 };
HOLES['river bank'] = { w: 12, d: 3.5 };
for (const c of ['broken', 'mended', 'fallen']) HOLES[`bridge ${c}`] = { w: 10.4, d: 5 };
Object.assign(PIECES, RIVER);

/** Enemies as the game draws them, outline and all, shot with `KIT_SET=enemies`. */
const ENEMIES: Record<string, () => Object3D> = {
	rusher: () => withHeir(posed(createEnemyView('rusher', 0.5, 0.7))),
	'rusher back': () => turned(posed(createEnemyView('rusher', 0.5, 0.7)), Math.PI * 0.8),
	'rusher tell': () => posed(createEnemyView('rusher', 0.5, 0.7), 0.7),
	'weak rusher': () => withHeir(posed(createEnemyView('weak-rusher', 0.45, 0.65))),
	caster: () => withHeir(posed(createEnemyView('caster', 0.45, 0.65))),
	'caster back': () => turned(posed(createEnemyView('caster', 0.45, 0.65)), Math.PI * 0.8),
	'caster tell': () => posed(createEnemyView('caster', 0.45, 0.65), 0.7),
	critter: () => withHeir(posed(createCritterView(0.28))),
};
Object.assign(PIECES, ENEMIES);

/** Guardians as the game draws them, held in each beat of the fight, shot with `KIT_SET=guardians`. */
const GUARDIANS: Record<string, () => Object3D> = {
	stag: () => withHeir(guardian('old-stag', 'circle')),
	'stag side': () => turned(guardian('old-stag', 'circle'), 1.35),
	'stag back': () => turned(guardian('old-stag', 'circle'), Math.PI * 0.8),
	'stag charge tell': () => guardian('old-stag', 'charge-tell', 0.7),
	'stag sweep tell': () => guardian('old-stag', 'sweep-tell', 0.7),
	'stag charge': () => turned(guardian('old-stag', 'charge'), 1.1),
	'stag kneel': () => guardian('old-stag', 'kneel'),
	'stag friendly': () => turned(guardian('old-stag', 'friendly'), 0.9),
	fawn: () => withHeir(guardian('fawn', 'circle')),
	'fawn back': () => turned(guardian('fawn', 'circle'), Math.PI * 0.8),
	'fawn charge tell': () => guardian('fawn', 'charge-tell', 0.7),
	'fawn kneel': () => turned(guardian('fawn', 'kneel'), 0.9),
	'troll in play': () => withHeir(tollan('guard')),
	'troll in play back': () => turned(tollan('guard'), Math.PI * 0.8),
	'troll slam tell': () => tollan('slam-tell', 0.7),
	'troll yield': () => tollan('kneel'),
	'reed caster close': () => turned(riverKit.reedCaster({ seed: 2 }).group, 0.35),
	'reed caster back': () => turned(riverKit.reedCaster({ seed: 2 }).group, Math.PI * 0.8),
};
Object.assign(PIECES, GUARDIANS);

function guardian(form: 'old-stag' | 'fawn', state: BrainState, tell: number | null = null): Object3D {
	const view = createGuardianView(form);
	// Long enough for every eased joint to arrive.
	for (let i = 0; i < 180; i++) view.animate(1 / 60, state, tell, 0);
	return turned(view.group, 0.35);
}

function tollan(state: TrollState, tell: number | null = null): Object3D {
	const body = kitBody(riverModule);
	for (let i = 0; i < 180; i++) body.pose({ realDt: 1 / 60, clock: i / 60, state, tell, speed: 0, reach: 0 });
	body.outline(state !== 'kneel');
	if (tell !== null) body.tint(0xff2a1a, 0.5);
	return turned(body.root, 0.35);
}

/** Trees, bushes and ground scatter, burnt ones too, shot with `KIT_SET=plants`. */
const PLANTS: Record<string, () => Object3D> = {
	'plant leafy': () => withHeir(kit.tree({ height: 4.2, seed: 2 })),
	'plant pine': () => withHeir(kit.tree({ height: 4.5, pine: true, seed: 5 })),
	'plant dead': () => withHeir(kit.grove({ w: 1.2, d: 1.2, h: 3, seed: 5, burnt: true })),
	'plant bramble': () => withHeir(kit.bramble({ seed: 3 })),
	'plant grove': () => kit.grove({ w: 6, d: 3, h: 3, seed: 7 }, 'forest'),
	'plant line': () => kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 3 }),
	'plant line burnt': () => kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 3, burnt: true }),
	'plant hedge': () => kit.treeLine({ w: 6, d: 0.5, h: 0.6, seed: 4 }),
	'plant thicket': () => kit.thicket({ w: 5, d: 3, h: 1.6, seed: 2 }),
	'plant thicket burnt': () => kit.thicket({ w: 5, d: 3, h: 1.6, seed: 2, burnt: true }),
	'plant scatter village': () => kit.scatter({ w: 9, d: 9, area: 'village', seed: 3 }),
	'plant scatter forest': () => kit.scatter({ w: 9, d: 9, area: 'forest', seed: 3 }),
	'plant scatter burnt': () => kit.scatter({ w: 9, d: 9, seed: 3, burnt: true }),
};
Object.assign(PIECES, PLANTS);

/** Villagers as story/ places them, front and back, shot with `KIT_SET=villagers`. */
const VILLAGERS: Record<string, () => Object3D> = {};
const ROLES = ['elder', 'child', 'shopkeeper', 'widow', 'woodcutter', 'ferryman', 'miller', 'miller-child', 'fisher-child'];
for (const role of ROLES) {
	VILLAGERS[role] = () => villager(role, 0, 0.35);
	VILLAGERS[`${role} back`] = () => villager(role, 0, Math.PI * 0.8);
}
VILLAGERS['woodcutter 2'] = () => villager('woodcutter', 0, 0.35, 'woodcutter-2');
VILLAGERS['woodcutter 2 back'] = () => villager('woodcutter', 0, Math.PI * 0.8, 'woodcutter-2');
VILLAGERS['grown-ups by the heir'] = () => lineUp(['elder', 'woodcutter', 'miller']);
VILLAGERS['children by the heir'] = () => lineUp(['child', 'miller-child', 'fisher-child']);
Object.assign(PIECES, VILLAGERS);

/** Villagers in a row with an adult heir at the end, for scale. */
function lineUp(roles: string[]): Object3D {
	const heir = buildHeir(lookFor(1, 2, 'adult'));
	heir.group.position.x = 1.15;
	return new Group().add(heir.group, ...roles.map((role, i) => villager(role, (i - 1.5) * 0.76, 0.1)));
}

function villager(role: string, x: number, facing: number, id = role): Object3D {
	return buildNpcView({ id, role, x, z: 0, facing }).object;
}

/** Props and loot, chests shut and open, shot with `KIT_SET=props`. */
const PROPS: Record<string, (area: Area) => Object3D> = {
	'three pots': () => row(0.95, kit.pot({ seed: 3 }), kit.pot({ seed: 1 }), kit.pot({ seed: 2 })),
	'three crates': () => row(1.15, kit.crate({ seed: 3 }), kit.crate({ seed: 1 }), kit.crate({ seed: 2 })),
	'three barrels': () => row(1.1, kit.barrel({ seed: 3 }), kit.barrel({ seed: 1 }), kit.barrel({ seed: 2 })),
	'chest shut': () => turned(openChest(false, 0), 0.35),
	'chest open': () => turned(openChest(false, 1.9), 0.35),
	'family chest shut': () => turned(openChest(true, 0), 0.35),
	'family chest open': () => turned(openChest(true, 1.9), 0.35),
	'chest back': () => turned(openChest(true, 0), Math.PI * 0.8),
	'stash shut': () => stash(false),
	'stash open': () => stash(true),
	'bank box': () => kit.bank(),
	'cellar shelf': () => kit.shelf({ w: 0.6, d: 5, h: 2, seed: 4 }),
	'yard trough': () => kit.trough({ w: 3, d: 0.8, h: 0.6 }),
	relic: () => {
		const r = new RelicMarker({ id: 'r', heirName: 'Aldric', coins: 30, position: { x: 0, y: 0, z: 0 } } as ConstructorParameters<typeof RelicMarker>[0]);
		r.frame(0, false);
		// The light pillar would set the framing.
		for (const o of [...r.object.children]) if (new Box3().setFromObject(o).max.y > 5) r.object.remove(o);
		return r.object;
	},
	pouch: () => {
		const g = withHeir(new Group());
		const heir = g.children[1]!;
		heir.position.set(0, 0, 0);
		heir.rotation.y = Math.PI * 0.8;
		const sack = new PouchSack();
		const facing = { x: Math.sin(heir.rotation.y), y: 0, z: Math.cos(heir.rotation.y) };
		for (let i = 0; i < 120; i++) sack.frame(1 / 60, { position: heir.position, facing } as unknown as Parameters<PouchSack['frame']>[1], 40);
		g.add(sack.object);
		return g;
	},
};
PROPS.coins = () => row(0.62, ...[0.13, 0.17, 0.21, 0.26].map((r) => loose(coinGeometry(r), 0xffc83d, r + 0.02, 1.2)));
PROPS.blade = () => {
	const { steel, gold, grip } = bladeGeometry();
	const g = new Group().add(loose(steel, 0xdfe6ee, 0), loose(gold, 0xd9a441, 0), loose(grip, 0x5a3a22, 0));
	g.rotation.set(-0.9, 0, 0.5);
	g.position.set(0, 0.7, 0);
	return new Group().add(g);
};
for (const [kind, colour] of [['pot', 0xc0794a], ['crate', 0x9c7a4c], ['stone', 0x6a6378], ['bone', 0xe8e0cc]] as const) PROPS[`${kind} shards`] = () => row(0.6, ...shardGeometries(kind).map((g, i) => {
	const m = loose(g, colour, 0.25, 0.5 + i);
	m.scale.setScalar(0.45);
	return m;
}));
PROPS['tell things'] = () => row(1.4, kit.stump({ w: 0.8, h: 0.4, seed: 9 }), kit.billets({ seed: 4 }), kit.mallet());
Object.assign(PIECES, PROPS);

/** What the first batches left: signs, thresholds, toadstools and the fallen tree. */
const odds = createMaterials();
const door = (kind: DoorTell['kind']) => {
	const g = buildTell({ kind, label: 'x' }, odds, false, 'north').group;
	for (const o of ['tell-icon-anchor', 'tell-caption']) g.getObjectByName(o)?.removeFromParent();
	return g;
};
const lit = (style: ExitStyle) => new Group().add(kit.door({ w: 2, seed: 3 }).frame, buildExitMarker(2, style, odds, 7).group);
const ODDS: Record<string, (area: Area) => Object3D> = {
	'sign and arm': () => PIECES.signpost!('village'),
	'bank sign': () => kit.bank({ seed: 2 }),
	'exit torches': () => lit('indoor'),
	'path stones': () => lit('village'),
	'waystone rune': () => {
		const rune = new Mesh(runeShape(0.26, 0.05, 0.42), odds.waystoneRune);
		rune.position.set(0, 1.35, 0.33);
		return new Group().add(kit.standingStone({ w: 0.9, d: 0.7, h: 2.2, seed: 5 }), rune);
	},
	'seal rune': () => {
		const rune = new Mesh(runeShape(0.55, 0.07, 0.9), odds.sealRune);
		rune.position.set(0, 1.6, 0.27);
		return new Group().add(kit.sealSlab({ w: 2.3, h: 2.9 }), rune);
	},
	'overgrown tell': () => door('overgrown'),
	'silted tell': () => door('silted'),
	'scorched tell': () => door('scorched'),
	'collapsed tell': () => door('collapsed-floor'),
	toadstools: () => row(0.95, ...[0, 1, 2].map((seed) => kit.toadstool({ w: 0.7, d: 0.7, h: 0.5, seed }))),
	'giant toadstools': () => row(1.4, ...[3, 4].map((seed) => kit.toadstool({ w: 1.1, d: 1.1, h: 1.2, seed }))),
	'burnt toadstools': () => row(0.8, ...[0, 1, 2].map((seed) => kit.toadstool({ w: 0.5, d: 0.5, h: 0.15, seed, burnt: true }))),
	'root ball': () => kit.rootBall({ w: 1.8, d: 1.6, h: 1.2, seed: 2 }),
	'fallen crown': () => kit.fallenCrown({ w: 1.4, d: 1.2, h: 0.7, seed: 2 }),
	'burnt tent': () => kit.burntTent({ w: 2.2, d: 1.8, h: 0.3, seed: 2 }),
	portcullis: () => riverKit.portcullis({ w: 3.6, d: 0.4, h: 3.2, seed: 2 }),
	'great trunk': () => kit.log({ w: 10, d: 1, h: 0.9, seed: 2 }),
};
Object.assign(PIECES, ODDS);

function loose(geometry: BufferGeometry, color: number, y: number, lean = 0): Mesh {
	const m = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, flatShading: true }));
	m.position.y = y;
	m.rotation.x = lean;
	m.castShadow = true;
	return m;
}

function row(gap: number, ...pieces: Object3D[]): Object3D {
	const g = new Group();
	pieces.forEach((o, i) => o.position.setX((i - (pieces.length - 1) / 2) * gap));
	return g.add(...pieces);
}

function openChest(family: boolean, by: number): Object3D {
	const c = kit.chest({ family });
	c.lid.rotation.x = -by;
	return c.group;
}

/** The stash as in play: world/'s chest with generation/'s lid on it. */
function stash(open: boolean): Object3D {
	const s = new StashScene(scene, { id: 'stash', kind: 'stash-chest', x: 0, z: 0 });
	if (open) s.settle();
	return new Group().add(kit.stashChest(), s.root);
}

function posed(view: EnemyView, tell: number | null = null): Object3D {
	view.setTelegraph(tell);
	view.animate(1 / 60, 1);
	return turned(view.group, 0.35);
}

function turned(o: Object3D, y: number): Object3D {
	o.rotation.y = y;
	return o;
}

/** The bridge along x over a stretch of deep water, as in ruined-bridge; broken with a weak board in its middle gap. */
function bridgeScene(condition: BridgeCondition): Object3D {
	const g = new Group();
	const gaps = [
		[-3.6, -2.6],
		[-0.32, 0.32],
		[2.3, 3.2],
	] as const;
	g.add(riverKit.water({ w: 10.4, d: 5, depth: BRIDGE_WATER_DEPTH, seed: 9 }).group);
	g.add(riverKit.bridge({ w: 3, d: 12, condition, gaps, along: 'x', seed: 4 }));
	if (condition === 'broken') {
		const weak = riverKit.deckPlank({ w: 3, d: 0.64, weak: true, seed: 5 });
		weak.rotation.y = Math.PI / 2;
		g.add(weak);
	}
	return g;
}

function trollIn(pose: TrollPose): Group {
	const t = riverKit.troll({ seed: 1 });
	t.pose(pose);
	return t.group;
}

/** An adult heir beside a figure, for scale. */
function withHeir(o: Object3D): Object3D {
	const g = new Group();
	const heir = buildHeir(lookFor(1, 2, 'adult'));
	heir.group.position.set(1.8, 0, 0.6);
	heir.group.rotation.y = -0.5;
	g.add(o, heir.group);
	return g;
}

let ground: Object3D | null = null;
let piece: Object3D | null = null;

function show(name: string, area: Area = 'village', zoom = 1) {
	applyLighting(scene, area as LightingArea);
	if (piece) scene.remove(piece);
	if (ground) scene.remove(ground);
	piece = PIECES[name]!(area);
	scene.add(piece);
	const box = new Box3().setFromObject(piece);
	const sphere = box.getBoundingSphere(new Sphere());
	const span = Math.max(4, sphere.radius * 2.6);
	const hole = name === 'pit' ? { w: 3, d: 2 } : HOLES[name];
	const g = new Group();
	// Ground round the piece, with a hole for a pit or water.
	const rects = hole
		? [
				{ x: 0, z: -(span / 2 + hole.d / 2) / 2, w: span, d: span / 2 - hole.d / 2 },
				{ x: 0, z: (span / 2 + hole.d / 2) / 2, w: span, d: span / 2 - hole.d / 2 },
				{ x: -(span / 2 + hole.w / 2) / 2, z: 0, w: span / 2 - hole.w / 2, d: hole.d },
				{ x: (span / 2 + hole.w / 2) / 2, z: 0, w: span / 2 - hole.w / 2, d: hole.d },
			]
		: [{ x: 0, z: 0, w: span, d: span }];
	for (const r of rects) g.add(kit.ground(r, area, 1));
	ground = g;
	scene.add(g);
	const p = (52 * Math.PI) / 180;
	const dist = Math.max(5, sphere.radius * 3.4);
	const target = new Vector3(0, box.max.y * 0.35, 0);
	camera.position.set(0, target.y + dist * Math.sin(p), dist * Math.cos(p));
	camera.lookAt(target);
	camera.zoom = zoom;
	camera.updateProjectionMatrix();
	renderer.render(scene, camera);
}

function resize() {
	const w = container.clientWidth;
	const h = container.clientHeight;
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
	renderer.setSize(w, h, false);
}
resize();

declare global {
	interface Window {
		__kit: unknown;
	}
}
window.__kit = {
	names: Object.keys(PIECES),
	river: Object.keys(RIVER),
	enemies: Object.keys(ENEMIES),
	guardians: Object.keys(GUARDIANS),
	plants: Object.keys(PLANTS),
	villagers: Object.keys(VILLAGERS),
	props: Object.keys(PROPS),
	odds: Object.keys(ODDS),
	show,
	stats: () => {
		let calls = 0;
		let triangles = 0;
		piece?.traverse((o) => {
			const m = o as { isMesh?: boolean; geometry?: { index: { count: number } | null; getAttribute(n: string): { count: number } } };
			if (m.isMesh && m.geometry) {
				calls++;
				triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
			}
		});
		return { meshes: calls, triangles };
	},
};

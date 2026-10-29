import { applyLighting, createLights, kit, type LightingArea } from '@art/index';
import { Box3, Group, NeutralToneMapping, type Object3D, PerspectiveCamera, Scene, Sphere, Vector3, WebGLRenderer } from 'three';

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
	pit: () => {
		const g = new Group();
		g.add(kit.pit({ w: 3, d: 2 }));
		return g;
	},
};

let ground: Object3D | null = null;
let piece: Object3D | null = null;

function show(name: string, area: Area = 'village') {
	applyLighting(scene, area as LightingArea);
	if (piece) scene.remove(piece);
	if (ground) scene.remove(ground);
	piece = PIECES[name]!(area);
	scene.add(piece);
	const box = new Box3().setFromObject(piece);
	const sphere = box.getBoundingSphere(new Sphere());
	const span = Math.max(4, sphere.radius * 2.6);
	const holes = name === 'pit' ? [{ x: 0, z: 0, w: 3, d: 2 }] : [];
	const g = new Group();
	// Ground round the piece, with a hole for the pit.
	const rects = holes.length
		? [
				{ x: 0, z: -span / 4 - 0.5, w: span, d: span / 2 - 1 },
				{ x: 0, z: span / 4 + 0.5, w: span, d: span / 2 - 1 },
				{ x: -span / 4 - 0.75, z: 0, w: span / 2 - 1.5, d: 2 },
				{ x: span / 4 + 0.75, z: 0, w: span / 2 - 1.5, d: 2 },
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

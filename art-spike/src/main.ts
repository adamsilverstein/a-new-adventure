import {
	AmbientLight,
	type AnimationAction,
	type AnimationClip,
	AnimationMixer,
	CircleGeometry,
	Color,
	DirectionalLight,
	GridHelper,
	HemisphereLight,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
	Scene,
	SkinnedMesh,
	Timer,
	WebGLRenderer,
} from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CLIP_NAMES, type ClipName, retarget } from './clips';
import { buildHeir } from './heir';
import { AGE_IDS, type AgeId, VARIANTS } from './variants';

/**
 * Viewer: the three heirs side by side under the game's camera and lights.
 * ?anim=walk&camera=game|close|portrait&source=code|glb&facing=0.5&clean=1
 */
type CameraMode = 'game' | 'close' | 'portrait';
type Source = 'code' | 'glb';

const params = new URLSearchParams(location.search);
const state = {
	anim: (params.get('anim') as ClipName) ?? 'idle',
	camera: (params.get('camera') as CameraMode) ?? 'game',
	source: (params.get('source') as Source) ?? 'code',
	facing: Number(params.get('facing') ?? 0.5),
};
if (params.get('clean')) document.body.classList.add('clean');

const container = document.getElementById('view')!;
const scene = new Scene();
scene.background = new Color(0x2a2633);
// Lights copied from src/core/renderer.ts so colours read as they will in game.
scene.add(new HemisphereLight(0xfff4e0, 0x403850, 0.9));
scene.add(new AmbientLight(0xffffff, 0.15));
const sun = new DirectionalLight(0xffffff, 1.6);
sun.position.set(6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
scene.add(sun);

const floor = new Mesh(new CircleGeometry(8, 48), new MeshStandardMaterial({ color: 0x5b5560, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new GridHelper(16, 16, 0x6c6672, 0x6c6672);
grid.position.y = 0.002;
scene.add(grid);

const camera = new PerspectiveCamera(40, 16 / 9, 0.05, 200);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

const SPACING = 1.3;

interface Slot {
	id: AgeId;
	root: Object3D;
	mixer: AnimationMixer;
	actions: Record<string, AnimationAction>;
	clips: AnimationClip[];
	triangles: number;
	bones: number;
}
let slots: Slot[] = [];

function makeSlot(id: AgeId, root: Object3D, clips: AnimationClip[], index: number): Slot {
	root.position.x = (index - 1) * SPACING;
	root.rotation.y = state.facing;
	scene.add(root);
	const mixer = new AnimationMixer(root);
	const actions = Object.fromEntries(clips.map((c) => [c.name, mixer.clipAction(c)]));
	let triangles = 0;
	let bones = 0;
	root.traverse((o) => {
		if (o instanceof SkinnedMesh) {
			o.castShadow = true;
			o.frustumCulled = false;
			const g = o.geometry;
			triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
			bones = o.skeleton.bones.length;
		}
	});
	return { id, root, mixer, actions, clips, triangles, bones };
}

async function load(source: Source) {
	for (const s of slots) scene.remove(s.root);
	if (source === 'code') {
		slots = AGE_IDS.map((id, i) => {
			const heir = buildHeir(VARIANTS[id]);
			return makeSlot(id, heir.group, CLIP_NAMES.map((n) => retarget(n, heir.rig)), i);
		});
	} else {
		const loader = new GLTFLoader();
		slots = await Promise.all(
			AGE_IDS.map(async (id, i) => {
				const gltf = await loader.loadAsync(`./glb/heir-${id}.glb`);
				return makeSlot(id, gltf.scene, gltf.animations, i);
			}),
		);
	}
	state.source = source;
	setAnim(state.anim);
}

function setAnim(name: ClipName) {
	state.anim = name;
	for (const s of slots) {
		s.mixer.stopAllAction();
		s.actions[name]?.reset().play();
	}
	syncUi();
}

/** Freeze every heir at time `t` (seconds) of `name`, for screenshots. */
function pose(name: ClipName, t: number) {
	setAnim(name);
	paused = true;
	for (const s of slots) s.mixer.setTime(t);
	renderer.render(scene, camera);
}

function setFacing(yaw: number) {
	state.facing = yaw;
	for (const s of slots) s.root.rotation.y = yaw;
}

function setCamera(mode: CameraMode) {
	state.camera = mode;
	if (mode === 'game') {
		// src/systems/camera OFFSET (0, 14, 11) looking at the player's feet, FOV 40.
		camera.fov = 40;
		camera.position.set(0, 14, 11);
		camera.lookAt(0, 0, 0);
	} else if (mode === 'close') {
		camera.fov = 30;
		camera.position.set(0, 1.9, 7);
		camera.lookAt(0, 0.85, 0);
	} else {
		camera.fov = 18;
		camera.position.set(0, 1.75, 6.5);
		camera.lookAt(0, 1.4, 0);
	}
	camera.updateProjectionMatrix();
	syncUi();
}

function resize() {
	const w = container.clientWidth;
	const h = container.clientHeight;
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
	renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);

async function exportGLB(id: AgeId): Promise<ArrayBuffer> {
	const heir = buildHeir(VARIANTS[id]);
	const clips = CLIP_NAMES.map((n) => retarget(n, heir.rig));
	const out = await new GLTFExporter().parseAsync(heir.group, { binary: true, animations: clips });
	return out as ArrayBuffer;
}

function toBase64(buf: ArrayBuffer): string {
	const bytes = new Uint8Array(buf);
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(s);
}

// --- UI
const groups: Record<string, string[]> = { anim: CLIP_NAMES, camera: ['game', 'close', 'portrait'], source: ['code', 'glb'] };
for (const [group, values] of Object.entries(groups)) {
	const row = document.querySelector(`[data-group="${group}"]`)!;
	for (const v of values) {
		const b = document.createElement('button');
		b.type = 'button';
		b.textContent = v;
		b.dataset.value = v;
		b.addEventListener('click', () => {
			paused = false;
			if (group === 'anim') setAnim(v as ClipName);
			else if (group === 'camera') setCamera(v as CameraMode);
			else void load(v as Source);
		});
		row.appendChild(b);
	}
}
document.getElementById('export')!.addEventListener('click', async () => {
	for (const id of AGE_IDS) {
		const url = URL.createObjectURL(new Blob([await exportGLB(id)], { type: 'model/gltf-binary' }));
		Object.assign(document.createElement('a'), { href: url, download: `heir-${id}.glb` }).click();
		URL.revokeObjectURL(url);
	}
});

function syncUi() {
	for (const [group, value] of [['anim', state.anim], ['camera', state.camera], ['source', state.source]]) {
		for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-group="${group}"] button`)) {
			b.setAttribute('aria-pressed', String(b.dataset.value === value));
		}
	}
	document.getElementById('stats')!.textContent = slots
		.map((s) => `${s.id.padEnd(6)} ${String(s.triangles).padStart(5)} tris  ${s.bones} bones  ${s.clips.length} clips`)
		.join('\n');
}

// --- Loop
let paused = false;
const timer = new Timer();
renderer.setAnimationLoop((now) => {
	timer.update(now);
	const dt = timer.getDelta();
	if (!paused) for (const s of slots) s.mixer.update(dt);
	renderer.render(scene, camera);
});

resize();
setCamera(state.camera);
const ready = load(state.source);

declare global {
	interface Window {
		__spike: unknown;
	}
}
window.__spike = {
	ready,
	setAnim,
	pose,
	setCamera,
	setFacing,
	load,
	exportGLB: async (id: AgeId) => toBase64(await exportGLB(id)),
	stats: () => slots.map(({ id, triangles, bones, clips }) => ({ id, triangles, bones, clips: clips.map((c) => c.name) })),
};

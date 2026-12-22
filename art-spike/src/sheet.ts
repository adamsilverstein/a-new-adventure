import { applyLighting, buildHeir, createLights, type HeirClip, type HeirModel, type LightingArea, lookFor, materials } from '@art/index';
import type { HeirAge } from '@core/types';

import { CircleGeometry, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, Timer, WebGLRenderer } from 'three';

/**
 * Contact-sheet viewer for src/art: heirs from the real library, under the
 * game's lights, at the game's camera. Driven by scripts/sheet.mjs.
 * ?ages=young,adult,old&seed=1&area=village
 */
type CameraMode = 'game' | 'close' | 'portrait' | 'above' | 'face';

const params = new URLSearchParams(location.search);
const container = document.getElementById('view')!;
const scene = new Scene();
createLights(scene);

const ground = new Mesh(new CircleGeometry(14, 48), materials.grass);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new PerspectiveCamera(40, 16 / 9, 0.05, 200);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.toneMapping = NeutralToneMapping;
container.appendChild(renderer.domElement);

const SPACING = 1.3;
let heirs: HeirModel[] = [];

function load(ages: HeirAge[], seed: number, generation: number) {
	for (const h of heirs) {
		scene.remove(h.group);
		h.dispose();
	}
	heirs = ages.map((age, i) => {
		const model = buildHeir(lookFor(seed, generation, age));
		model.group.position.x = (i - (ages.length - 1) / 2) * SPACING;
		scene.add(model.group);
		return model;
	});
}

let paused = false;
function pose(clip: HeirClip, t: number) {
	paused = true;
	for (const h of heirs) h.pose(clip, t);
	renderer.render(scene, camera);
}

function setFacing(yaw: number) {
	for (const h of heirs) h.group.rotation.y = yaw;
}

function setCamera(mode: CameraMode) {
	if (mode === 'game') {
		// src/systems/camera RIG: pitch 52 degrees, distance 16.5, FOV 40, looking at the feet.
		const p = (52 * Math.PI) / 180;
		camera.fov = 40;
		camera.position.set(0, 16.5 * Math.sin(p), 16.5 * Math.cos(p));
		camera.lookAt(0, 0, 0);
	} else if (mode === 'above') {
		// The game's pitch, close up.
		const p = (52 * Math.PI) / 180;
		camera.fov = 30;
		camera.position.set(0, 0.8 + 5 * Math.sin(p), 5 * Math.cos(p));
		camera.lookAt(0, 0.8, 0);
	} else if (mode === 'face') {
		camera.fov = 12;
		camera.position.set(0, 2, 5);
		camera.lookAt(0, 1.45, 0);
	} else if (mode === 'close') {
		camera.fov = 30;
		camera.position.set(0, 1.9, 7);
		camera.lookAt(0, 0.85, 0);
	} else {
		camera.fov = 18;
		camera.position.set(0, 1.6, 6.5);
		camera.lookAt(0, 1.25, 0);
	}
	camera.updateProjectionMatrix();
}

function setArea(area: LightingArea) {
	applyLighting(scene, area);
	ground.material = area === 'forest' ? materials.leaf : materials.grass;
}

function resize() {
	const w = container.clientWidth;
	const h = container.clientHeight;
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
	renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);

const timer = new Timer();
renderer.setAnimationLoop((now) => {
	timer.update(now);
	if (!paused) for (const h of heirs) h.mixer.update(timer.getDelta());
	renderer.render(scene, camera);
});

resize();
setCamera('game');
setArea((params.get('area') as LightingArea) ?? 'village');
load(((params.get('ages') ?? 'young,adult,old').split(',') as HeirAge[]), Number(params.get('seed') ?? 1), Number(params.get('generation') ?? 1));
pose('walk', 0);

declare global {
	interface Window {
		__sheet: unknown;
	}
}
window.__sheet = {
	load,
	pose,
	setCamera,
	setFacing,
	setArea,
	stats: () => heirs.map((model) => ({ age: model.body.age, triangles: model.triangles, bones: model.rig.skeleton.bones.length, clips: Object.keys(model.clips), height: model.height })),
};

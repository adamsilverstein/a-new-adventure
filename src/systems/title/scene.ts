import { buildHeir, type HeirModel } from '@art/index';
import { lumpy, Parts } from '@art/kit/parts';
import type { HeirLook } from '@core/types';
import {
	BackSide,
	BoxGeometry,
	CircleGeometry,
	Color,
	ConeGeometry,
	CylinderGeometry,
	DirectionalLight,
	Float32BufferAttribute,
	Group,
	HemisphereLight,
	IcosahedronGeometry,
	type Material,
	Mesh,
	MeshBasicMaterial,
	type MeshStandardMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	SphereGeometry,
	type WebGLProgramParametersWithUniforms,
} from 'three';
import { crag, HIGH_Z, highSky } from './tall';

/** The ridge, and each band of hills, repeats after this many metres, so the walk never ends. */
const RIDGE_PERIOD = 24;
const HILL_PERIOD = 84;
const WALK_SPEED = 0.62;
/** Metres between one heir and the next, where the window has the room. Uneven, so the line reads as people and not a pattern. */
const GAPS = [1.02, 0.9, 1.08, 0.94, 1.04];
/** The living heir and the five before them. `fit()` closes the line up until they all show whole; a longer one would be a crowd. */
export const MAX_WALKERS = 6;
/** Where the living heir stands, as a share of the half width: against the sun. */
const LEAD = 0.36;
/** Metres kept clear behind the last one, for a cape and a swinging arm. */
const REAR = 0.55;
/** The closest the line walks, as a share of GAPS. Where even that is too long, the view widens instead. */
const CLOSEST = 0.62;

const FOV = 24;
const CAMERA_Z = 7.6;
const CAMERA_Y = 1.3;
/** Half the height of the view at the walkers, metres. */
const HALF = CAMERA_Z * Math.tan(((FOV / 2) * Math.PI) / 180);
const CASTLE_Z = -62;
const CASTLE_SCALE = 0.74;
/** The top of the highest spire, in the castle's own metres. */
const SPIRE = 18.4;
/** How far up a tall window's sky that spire reaches, and the most the castle grows to get there: any larger and it hides the sun. The rest is rock. */
const SPIRE_SHARE = 0.66;
const TALL_CASTLE_SCALE = 0.82;
const FIELD_Y = -1.2;
const SUN_Z = -118;
/** The most the sun moves clear of the crag, as a share of the half width. */
const SUN_ASIDE = 0.17;
/** How steeply up the painted sky has gone to night. */
const DUSK_SLOPE = 0.215;

/** Height of the ridge at `x`. Periodic over RIDGE_PERIOD. */
export function ridge(x: number): number {
	const a = (x / RIDGE_PERIOD) * Math.PI * 2;
	return 0.07 * Math.sin(a) + 0.04 * Math.sin(a * 3 + 1.3) + 0.012 * Math.sin(a * 7 + 0.4);
}

export interface TitleStage {
	scene: Scene;
	camera: PerspectiveCamera;
	/**
	 * Frame the picture for a window of this size whose bottom `covered` px are under the title's cloth band:
	 * the walkers' feet stand just above it, the living heir against the sun, and the castle whole beside them.
	 */
	fit(width: number, height: number, covered: number): void;
	/** Walk on by `dt` seconds. */
	update(dt: number): void;
	dispose(): void;
}

/**
 * How far each heir has faded towards the dusk: 0 for the living one, then more with each generation back.
 * The profile of a face is a few pixels here, so the ones behind read by their outline.
 */
export const fadeOf = (index: number): number => (index === 0 ? 0 : Math.min(0.92, 0.5 + index * 0.12));

function painted(mesh: Mesh, stops: [number, number][], at: (i: number) => number): void {
	const pos = mesh.geometry.getAttribute('position');
	const col = new Float32Array(pos.count * 3);
	const c = new Color();
	for (let i = 0; i < pos.count; i++) {
		const y = at(i);
		let k = 0;
		while (k < stops.length - 2 && y > stops[k + 1]![0]) k++;
		const [y0, a] = stops[k]!;
		const [y1, b] = stops[k + 1]!;
		c.set(a).lerp(new Color(b), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
		col.set([c.r, c.g, c.b], i * 3);
	}
	mesh.geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
}

function sky(): Mesh {
	const mesh = new Mesh(new SphereGeometry(140, 24, 60), new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }));
	const pos = mesh.geometry.getAttribute('position');
	painted(
		mesh,
		[
			[-0.04, 0xffdd88],
			[0.03, 0xffbb55],
			[0.075, 0xee8844],
			[0.115, 0xaa5555],
			[0.155, 0x664466],
			[0.21, 0x2a2044],
		],
		(i) => pos.getY(i) / 140,
	);
	return mesh;
}

/** Long thin clouds, bright underneath where the sun catches them. They drift at their own pace. */
function clouds(): Group {
	const group = new Group();
	for (const [x, y, w, h, speed, top, under] of [
		[-44, 21, 46, 1.5, 0.5, 0x553355, 0xaa5555],
		[14, 18.5, 60, 1.1, 0.34, 0x885566, 0xee8844],
		[-20, 14, 52, 1.3, 0.42, 0xaa5555, 0xffbb55],
		[46, 25, 50, 1.8, 0.62, 0x443355, 0x885566],
		[40, 11, 44, 0.8, 0.28, 0xcc7744, 0xffdd88],
		[-52, 9.5, 36, 0.7, 0.24, 0xcc7744, 0xffdd88],
	] as const) {
		const mesh = new Mesh(new CircleGeometry(1, 26), new MeshBasicMaterial({ vertexColors: true, fog: false }));
		const pos = mesh.geometry.getAttribute('position');
		// A ragged lens: the rim wanders, more above than below.
		for (let i = 1; i < pos.count; i++) {
			const px = pos.getX(i);
			const py = pos.getY(i);
			pos.setY(i, py * (py > 0 ? 0.75 + 0.45 * Math.sin(px * 9 + x) : 0.55));
		}
		painted(mesh, [[-0.5, under], [0.7, top]], (i) => pos.getY(i));
		mesh.scale.set(w / 2, h, 1);
		mesh.position.set(x, y, -112);
		mesh.userData.speed = speed;
		group.add(mesh);
	}
	return group;
}

/** One band of hills with its trees, two periods long, so it can slide by one and start again. */
function hills(seed: number, z: number, hillsAt: readonly (readonly [x: number, r: number, h: number])[], trees: number, colours: { color: number; top: number }): Mesh {
	const p = new Parts(seed);
	for (const copy of [-0.5, 0.5]) {
		const from = copy * HILL_PERIOD;
		for (const [x, r, h] of hillsAt) {
			p.add(lumpy(new SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, x + seed), { ...colours, at: [from + x, -1.2, z], scale: [1, h / r, 0.35] });
		}
		for (let i = 0; i < trees; i++) {
			const x = from + ((i + 0.5 + 0.28 * Math.sin(i * 7.1 + seed)) / trees) * HILL_PERIOD;
			const size = 0.8 + 0.35 * Math.sin(i * 3.7 + seed);
			p.add(new CylinderGeometry(0.14, 0.24, 5, 5), { color: 0x221510, at: [x, size * 0.6 - 0.9, z + 4] });
			p.add(lumpy(new IcosahedronGeometry(size, 0), 0.2, i), { color: 0x0d0a08, top: 0x3a5a22, at: [x, 1.7 + size * 1.1, z + 4] });
		}
	}
	return p.build(`title:hills-${seed}`);
}

/** The valley floor between the ridge and the hills: barley, brightest where the low sun rakes it. */
function field(): Mesh {
	const mesh = new Mesh(new PlaneGeometry(260, 100, 1, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ vertexColors: true, fog: false }));
	mesh.position.set(0, FIELD_Y, -52);
	const pos = mesh.geometry.getAttribute('position');
	painted(mesh, [[-50, 0x776633], [12, 0x886622], [30, 0xcc9944], [44, 0x774422]], (i) => pos.getZ(i));
	return mesh;
}

/** The castle the family walks towards, on its own hill. Built around x = 0. */
function castle(): { stone: Mesh; windows: Mesh[]; hillVertices: number } {
	const p = new Parts(23);
	const base = 3.4;
	const hill = lumpy(new SphereGeometry(17, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, 3);
	// Added first, so `fit()` can leave it out by where drawing starts.
	const hillVertices = hill.index!.count;
	p.add(hill, { color: 0x1a2a11, top: 0x3a5a22, at: [0, -1.5, 0], scale: [1, 0.33, 0.6] });
	const stone = { color: 0x443344, top: 0xaa8877 };
	const roof = { color: 0x661111, top: 0xcc3322 };
	p.add(new CylinderGeometry(6, 6.6, 3.4, 12, 1, true), { ...stone, at: [0, base + 1.2, 0] });
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2;
		p.add(new BoxGeometry(1.3, 0.8, 0.5), { ...stone, at: [Math.sin(a) * 5.9, base + 3.2, Math.cos(a) * 5.9], rot: [0, a, 0] });
	}
	for (const [x, z, h, r] of [
		[-5.8, 1.6, 5.2, 1.05],
		[5.8, 1.6, 4.9, 1.05],
		[-2.4, 5.4, 4.1, 0.9],
		[2.6, 5.4, 4.3, 0.9],
		[-3.3, -3.2, 7.2, 1.15],
		[3.6, -2.4, 8.6, 1.25],
	] as const) {
		p.add(new CylinderGeometry(r, r * 1.1, h, 8), { ...stone, at: [x, base + h / 2, z] });
		p.add(new ConeGeometry(r * 1.45, r * 2.5, 8), { ...roof, at: [x, base + h + r * 1.2, z] });
	}
	p.add(new CylinderGeometry(2.1, 2.4, 9.6, 8), { ...stone, at: [0, base + 4.7, 0] });
	p.add(new ConeGeometry(2.9, 3.9, 8), { ...roof, at: [0, base + 11.4, 0] });
	p.add(new CylinderGeometry(0.13, 0.13, 2.2, 4), { color: 0x33221a, at: [0, base + 14.1, 0] });
	p.add(new PlaneGeometry(1.9, 1), { color: 0xbb2222, top: 0xffcc55, at: [-1, base + 14.6, 0] });
	// Lit windows in two sets, so they don't all waver together.
	const windows = [
		[
			[0.5, 6.7, 2.25],
			[-3.3, 5.4, -2],
			[2.6, 3, 6.35],
		],
		[
			[-0.7, 4.7, 2.3],
			[3.6, 6.2, -1.1],
			[-2.4, 2.8, 6.35],
		],
	].map((set) => {
		const w = new Parts(5);
		for (const [x, y, z] of set as [number, number, number][]) w.add(new BoxGeometry(0.42, 0.78, 0.2), { color: 0xffffff, at: [x, base + y, z], tint: 0 });
		return w.build('title:windows', new MeshBasicMaterial({ color: 0xffdd88, fog: false }));
	});
	return { stone: p.build('title:castle'), windows, hillVertices };
}

/** The path the family walks: two periods long, sliding under them. */
function path(): Mesh {
	const p = new Parts(31);
	const step = 0.4;
	const across = Math.round(RIDGE_PERIOD / step);
	for (let i = 0; i < across * 2; i++) {
		const x = -RIDGE_PERIOD / 2 + (i + 0.5) * step;
		const h = ridge(x);
		const slope = Math.atan2(ridge(x + step / 2) - ridge(x - step / 2), step);
		p.add(new BoxGeometry(step * 1.1, 3, 2.2), { color: 0x221510, top: 0x664022, at: [x, h - 1.5, -0.2], rot: [0, 0, slope], tint: 0.03 });
		const k = i % across;
		if (k % 13 === 4) p.add(lumpy(new IcosahedronGeometry(0.1 + (k % 3) * 0.03, 0), 0.2, k), { color: 0x33221a, top: 0x776655, at: [x, h + 0.02, 0.72] });
		if (k === 9 || k === 31) p.add(new CylinderGeometry(0.035, 0.05, 0.7, 5), { color: 0x221510, top: 0x442a1a, at: [x, h + 0.3, -1], rot: [0, 0, 0.09] });
	}
	return p.build('title:path');
}

/** Wind for the grass: each blade leans by its height, in a gust that crosses the ridge. */
interface Wind {
	value: number;
}

function grass(wind: Wind): Mesh {
	const p = new Parts(37);
	const step = 0.05;
	const across = Math.round(RIDGE_PERIOD / step);
	for (let i = 0; i < across * 2; i++) {
		const k = i % across;
		// Tufts, with bare path between them.
		if (Math.sin(k * 0.29) + Math.sin(k * 0.083 + 2) < 0.5) continue;
		const x = -RIDGE_PERIOD / 2 + (i + 0.5) * step;
		const near = k % 2 ? 0.86 : -0.95;
		p.add(new ConeGeometry(0.03, 0.1 + 0.15 * Math.abs(Math.sin(k * 2.3)), 3), { color: 0x1a2a11, top: near > 0 ? 0x99bb55 : 0x779944, at: [x, ridge(x) + 0.05, near], rot: [0, 0, 0.35 * Math.sin(k * 5.1)] });
	}
	const mesh = p.build('title:grass');
	const pos = mesh.geometry.getAttribute('position');
	const lean = Float32Array.from({ length: pos.count }, (_, i) => Math.max(0, pos.getY(i) - ridge(pos.getX(i))));
	mesh.geometry.setAttribute('lean', new Float32BufferAttribute(lean, 1));
	const material = (mesh.material as MeshStandardMaterial).clone();
	material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
		shader.uniforms.wind = wind;
		shader.vertexShader = `attribute float lean;\nuniform float wind;\n${shader.vertexShader}`.replace(
			'#include <begin_vertex>',
			'#include <begin_vertex>\ntransformed.x += lean * (0.3 + 0.55 * sin(wind * 2.1 - position.x * 1.3) + 0.2 * sin(wind * 5.3 + position.x * 4.0));',
		);
	};
	mesh.material = material;
	return mesh;
}

/**
 * The living heir's sword arm: the blade back over the shoulder, clear of everyone. Set on the bones after the walk
 * clip, which owns the rest of the body. The ones behind have empty hands: each passed the sword on.
 */
function shoulder(heir: HeirModel, t: number): void {
	const { bones } = heir.rig;
	bones['UpperArm.R'].rotation.set(-0.5 + Math.sin(t * 5) * 0.05, 0, -0.18);
	bones['LowerArm.R'].rotation.set(-2.1, 0, 0);
	bones['Hand.R'].rotation.set(-1.25, 0, 0);
}

/** The title's painted dusk: the family, living heir first, walking a ridge towards the castle. */
export function buildTitleStage(family: readonly HeirLook[]): TitleStage {
	const scene = new Scene();
	scene.background = new Color(0x2a2044);
	const sun = new Mesh(new CircleGeometry(6.4, 28), new MeshBasicMaterial({ color: 0xffeebb, fog: false }));
	sun.name = 'title:sun';
	const drift = clouds();
	const wind: Wind = { value: 0 };
	const ground = path();
	const blades = grass(wind);
	const { stone, windows, hillVertices } = castle();
	const keep = new Group();
	const rock = crag();
	keep.add(stone, rock.group, ...windows);
	keep.name = 'title:keep';
	const far = hills(3, -84, [[6, 26, 6.4], [34, 30, 7.6], [62, 24, 5.6]], 0, { color: 0x553344, top: 0xaa6655 });
	const middle = hills(7, -52, [[10, 20, 4], [40, 24, 3.4], [70, 18, 4.4]], 10, { color: 0x33331a, top: 0x776633 });
	const near = hills(11, -30, [[4, 15, 1.9], [26, 17, 2.3], [50, 15, 1.7], [70, 14, 2.4]], 5, { color: 0x1a2211, top: 0x3a5a22 });
	const hedges = hills(13, -17, [[8, 7, 0.5], [30, 9, 0.7], [52, 6, 0.45], [71, 8, 0.6]], 0, { color: 0x1a2211, top: 0x55662a });
	const high = highSky();
	const dome = sky();
	scene.add(dome, sun, drift, high.group, keep, far, middle, near, field(), hedges, ground, blades);
	const key = new DirectionalLight(0xffcc88, 2);
	key.position.set(3, 2.6, 5);
	const rim = new DirectionalLight(0xff9955, 5);
	rim.position.set(1.5, 3, -7);
	scene.add(key, rim, new HemisphereLight(0x8888bb, 0x442a1a, 0.9));

	const camera = new PerspectiveCamera(FOV, 16 / 9, 0.1, 400);
	camera.position.set(0, CAMERA_Y, CAMERA_Z);

	const dusk = new Color(0x33203a);
	const walkers = family.slice(0, MAX_WALKERS).map((look, i) => {
		const heir = buildHeir(look, { sword: i === 0 });
		heir.group.rotation.y = Math.PI / 2 - (i === 0 ? 0.5 : 0.22 + 0.1 * Math.sin(i * 2.4));
		const pace = 0.94 + 0.13 * Math.abs(Math.sin(i * 1.9 + 0.4));
		heir.mixer.clipAction(heir.clips.walk).setEffectiveTimeScale(pace).play();
		heir.mixer.update(0.22 + i * 0.29);
		const fade = fadeOf(i);
		if (fade > 0) {
			// Darkened, then lifted to the dusk's own violet, so a far ancestor is a shape in the air and not a black hole.
			const m = heir.ownMaterial();
			m.color.setScalar(1 - fade);
			m.emissive.copy(dusk).multiplyScalar(fade * 0.7);
		}
		scene.add(heir.group);
		return heir;
	});

	let time = 0;
	let walked = 0;
	let leadX = 1;
	let spacing = 1;
	const slide = (mesh: Mesh, speed: number, period: number) => (mesh.position.x = -((walked * speed) % period));
	const settle = () => {
		if (high.group.visible) high.update(time);
		slide(ground, 1, RIDGE_PERIOD);
		slide(blades, 1, RIDGE_PERIOD);
		slide(hedges, 0.72, HILL_PERIOD);
		slide(near, 0.5, HILL_PERIOD);
		slide(middle, 0.26, HILL_PERIOD);
		slide(far, 0.12, HILL_PERIOD);
		let x = leadX;
		walkers.forEach((heir, i) => {
			if (i > 0) x -= GAPS[i - 1]! * spacing;
			heir.group.position.set(x, ridge(x + walked), i % 2 ? -0.16 : 0.06);
		});
		wind.value = time;
		windows.forEach((set, i) => {
			const flame = 0.82 + 0.12 * Math.sin(time * (3.1 + i) + i * 2) + 0.06 * Math.sin(time * (11.3 - i * 2));
			(set.material as MeshBasicMaterial).color.setRGB(flame, flame * 0.72, flame * 0.28);
		});
	};
	/** What the walk clip leaves to this scene. Once after each mixer update, which resets the bones it adds to. */
	const dress = () =>
		walkers.forEach((heir, i) => {
			if (i === 0) shoulder(heir, time);
			// The cape lifts on the same gust that bends the grass.
			const cape = heir.rig.bones.Cape;
			cape.rotation.x += 0.2 + 0.16 * Math.sin(time * 2.1 + i * 1.3) + 0.05 * Math.sin(time * 6.1 + i);
			cape.rotation.z += 0.06 * Math.sin(time * 3.3 + i * 2);
		});
	dress();
	settle();

	return {
		scene,
		camera,
		fit(width, height, covered) {
			// The fov spans the part above the band; the view then runs on below it, under the cloth.
			const clear = Math.max(1, height - Math.min(covered, height * 0.6));
			const aspect = width / clear;
			camera.aspect = aspect;
			const line = GAPS.slice(0, walkers.length - 1).reduce((sum, gap) => sum + gap, 0);
			// From the living heir to the left edge, at the plain view.
			const behind = (1 + LEAD) * HALF * aspect;
			camera.zoom = Math.min(1, behind / (line * CLOSEST + REAR));
			spacing = line ? Math.min(1, (behind / camera.zoom - REAR) / line) : 1;
			// Widening the view lifts the walkers off the foot of a tall window, over bare earth: set them back down.
			const tall = width < clear;
			const down = tall ? (CAMERA_Y / HALF) * (1 - camera.zoom) : 0;
			camera.setViewOffset(width, clear, 0, (-down * clear) / 2, width, height);
			const at = (share: number, z: number) => (share * HALF * aspect * ((CAMERA_Z - z) / CAMERA_Z)) / camera.zoom;
			leadX = at(LEAD, 0);
			sun.position.set(at(LEAD, SUN_Z), 7.4, SUN_Z);
			// A tall window has as much sky again above all this: the castle climbs into it, and the high sky fills the rest.
			high.group.visible = rock.group.visible = tall;
			// On a crag there: lifted, the broad hill would cover the sun behind the living heir.
			stone.geometry.setDrawRange(tall ? hillVertices : 0, Infinity);
			const up = (z: number) => ((1 + down) * HALF * ((CAMERA_Z - z) / CAMERA_Z)) / camera.zoom;
			// The dusk stretches with the sky, so night starts near the top and not half way up.
			dome.scale.y = tall ? Math.max(1, (up(0) / CAMERA_Z / DUSK_SLOPE) * 0.95) : 1;
			const spire = tall ? CAMERA_Y + up(CASTLE_Z) * SPIRE_SHARE : SPIRE * CASTLE_SCALE;
			const scale = tall ? Math.min(TALL_CASTLE_SCALE, spire / SPIRE) : CASTLE_SCALE;
			keep.scale.setScalar(scale);
			keep.position.set(Math.min(at(0.74, CASTLE_Z), at(1, CASTLE_Z) - 8 * scale), spire - SPIRE * scale, CASTLE_Z);
			if (tall) {
				// The sun steps out from behind the rock, and still stands at the living heir's shoulder.
				sun.position.x = at(LEAD - SUN_ASIDE * rock.fit(keep.position.y / scale), SUN_Z);
				high.fit(at(1, HIGH_Z), up(HIGH_Z), CAMERA_Y);
				const further = (CAMERA_Z - HIGH_Z) / (CAMERA_Z - CASTLE_Z);
				high.roost(keep.position.x * further, CAMERA_Y + (spire - CAMERA_Y) * further);
			}
			settle();
		},
		update(dt) {
			time += dt;
			walked += dt * WALK_SPEED;
			for (const cloud of drift.children) {
				cloud.position.x -= (cloud.userData.speed as number) * dt;
				if (cloud.position.x < -100) cloud.position.x += 200;
			}
			for (const heir of walkers) heir.mixer.update(dt);
			dress();
			settle();
		},
		dispose() {
			for (const heir of walkers) {
				scene.remove(heir.group);
				heir.dispose();
			}
			scene.traverse((o) => {
				if (!(o instanceof Mesh)) return;
				o.geometry.dispose();
				// The kit's shared material stays; the ones made here go.
				if (o.material instanceof MeshBasicMaterial || o === blades) (o.material as Material).dispose();
			});
		},
	};
}

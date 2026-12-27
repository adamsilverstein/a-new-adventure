import { HIP, rusherModel } from '@art/creatures/index';
import { kit } from '@art/kit/index';
import { coinGeometry } from '@art/loot';
import { withAir } from '@art/look/atmosphere';
import { materials } from '@art/materials';
import { AdditiveBlending, BackSide, type Camera, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, type Scene, Shape, ShapeGeometry } from 'three';

/** Its size next to the runt it is drawn as, and the chest's: nearly as big as its bearer, so it is what is seen first. */
const BODY = 0.8;
const CHEST = 0.98;
const STRIDE = 4.2;

const once = <T>(make: () => T) => {
	let made: T | undefined;
	return () => (made ??= make());
};
const model = once(() => rusherModel(true));
const chestOf = once(() => kit.chest({ seed: 588 }).group);
/** Gold, where everything that attacks is outlined in blue. */
const OUTLINE = new MeshBasicMaterial({ color: 0xffd45e, side: BackSide });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const shadowGeometry = new CircleGeometry(0.6, 20);

/** The chest, sharing the kit's meshes, so it is never disposed. */
function chest(): Object3D {
	const c = chestOf().clone();
	c.traverse((o) => {
		o.castShadow = true;
		o.userData.noCutaway = true;
	});
	return c;
}

export interface RunawayView {
	/** The chest has been knocked off it. */
	drop(): void;
	frame(dt: number, at: { x: number; z: number; facing: number }): void;
	dispose(): void;
}

/** Not seen until its first frame: at no size, so it is drawn once and built before it is wanted. */
export function createRunawayView(scene: Scene): RunawayView {
	const root = new Group();
	root.name = 'surprise:runaway';
	root.scale.setScalar(0.0001);
	const body = withAir(materials.vertex.clone(), 'figure');
	const figure = new Group();
	const outline = new Mesh(model().outline, OUTLINE);
	const hide = new Mesh(model().body, body);
	hide.castShadow = true;
	for (const m of [outline, hide]) m.userData.noCutaway = true;
	figure.add(outline, hide);
	const legs = model().legs.map((geometry, i) => {
		const leg = new Mesh(geometry, body);
		leg.userData.noCutaway = true;
		leg.position.set(i ? HIP[0] : -HIP[0], HIP[1], HIP[2]);
		figure.add(leg);
		return leg;
	});
	figure.scale.setScalar(BODY);
	const load = chest();
	load.scale.setScalar(CHEST);
	const pose = new Group();
	pose.add(figure, load);
	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	root.add(pose, shadow);
	scene.add(root);
	let walked = 0;
	let last: { x: number; z: number } | null = null;

	return {
		drop: () => load.removeFromParent(),
		frame(_dt, at) {
			walked += last ? Math.hypot(at.x - last.x, at.z - last.z) * STRIDE : 0;
			last = { x: at.x, z: at.z };
			root.scale.setScalar(1);
			root.position.set(at.x, 0, at.z);
			root.rotation.y = at.facing;
			legs.forEach((leg, i) => (leg.rotation.x = Math.sin(walked + i * Math.PI) * 0.75));
			const hop = Math.abs(Math.sin(walked));
			// Bent under the load, which jumps a beat behind it.
			pose.rotation.set(0.12, 0, Math.sin(walked) * 0.07);
			pose.position.y = hop * 0.09;
			load.position.set(0, 0.98 + Math.abs(Math.sin(walked - 0.7)) * 0.1, -0.24);
			load.rotation.set(-0.12, 0, Math.sin(walked - 0.7) * 0.1);
		},
		dispose() {
			root.removeFromParent();
			body.dispose();
		},
	};
}

export interface HoardView {
	frame(dt: number, camera: Camera): void;
	dispose(): void;
}

/** A four-pointed glint, a metre across. */
function star(): Shape {
	const s = new Shape();
	for (let i = 0; i < 8; i++) {
		const r = i % 2 ? 0.07 : 0.5;
		const a = (i / 8) * Math.PI * 2;
		s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
	}
	return s;
}

const GLINTS = [
	{ x: 0.05, y: 0.75, size: 1, at: 0 },
	{ x: -0.42, y: 0.4, size: 0.6, at: 1.1 },
	{ x: 0.45, y: 0.32, size: 0.5, at: 1.9 },
];
const EVERY = 2.6;

/** The chest it dropped, tipped over with coins round it, under a few glints and a low shaft of light. */
export function createHoardView(scene: Scene, at: { x: number; z: number }): HoardView {
	const root = new Group();
	root.name = 'surprise:hoard';
	root.position.set(at.x, 0, at.z);
	const box = chest();
	box.scale.setScalar(0.8);
	box.position.set(0, 0.3, -0.1);
	box.rotation.set(1.15, 0.5, 0.12);
	const gold = new MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a4a00, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.35, flatShading: true });
	const coin = coinGeometry(0.13, 0.04);
	root.add(box);
	for (let i = 0; i < 7; i++) {
		const c = new Mesh(coin, gold);
		c.position.set(Math.cos(i * 1.9) * (0.35 + (i % 3) * 0.12), 0.04 + (i % 2) * 0.03, 0.42 + Math.sin(i * 1.9) * 0.28);
		c.rotation.set((i % 3) * 0.2, i, 0);
		root.add(c);
	}
	const light = new MeshBasicMaterial({ color: 0xfff2b8, transparent: true, side: DoubleSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
	const shape = new ShapeGeometry(star());
	const glints = GLINTS.map(() => new Mesh(shape, light));
	const beam = new Mesh(new CylinderGeometry(0.3, 0.5, 3, 16, 1, true), new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false }));
	beam.position.y = 1.5;
	for (const g of glints) g.renderOrder = 20;
	root.add(beam, ...glints);
	scene.add(root);
	let clock = 0;

	return {
		frame(dt, camera) {
			clock += dt;
			glints.forEach((g, i) => {
				const { x, y, size, at: from } = GLINTS[i]!;
				const t = ((clock + EVERY - from) % EVERY) / 1.1;
				g.position.set(x, y, 0.35);
				g.quaternion.copy(camera.quaternion);
				g.rotateZ(t * 0.5);
				// The biggest never quite goes out, so there is always something to see.
				g.scale.setScalar(size * Math.max(i ? 0.0001 : 0.4, t < 1 ? Math.sin(t * Math.PI) : 0));
			});
			(beam.material as MeshBasicMaterial).opacity = 0.14 + 0.08 * Math.sin(clock * 2.4);
		},
		dispose() {
			root.removeFromParent();
			for (const g of [coin, shape, beam.geometry]) g.dispose();
			for (const m of [gold, light, beam.material as MeshBasicMaterial]) m.dispose();
		},
	};
}

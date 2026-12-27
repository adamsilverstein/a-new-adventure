import { withAir } from '@art/look/atmosphere';
import { AdditiveBlending, BufferAttribute, CircleGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Quaternion, RingGeometry, Vector3 } from 'three';
import { type Inked, KEELBACK, type KeelbackModel, keelbackModel } from '@art/creatures/index';
import { materials } from '@art/materials';
import { WARNING_ORDER } from '@art/strokes';
import type { Brain } from './ai';
import { Reaction } from './reaction';
import type { EnemyTuning } from './tuning';
import { applyFlash, type EnemyView, FLASH, inked, NO_BLOW, once, RING_Y, ringGeometry, SHADOW, shadowGeometry, shrugLean, spend, SHRUG, TELL } from './views';

const model = once<KeelbackModel>(() => keelbackModel());

export function prepareTankModel(): void {
	model();
}

/** What a tank first shows mid-fight, for `createWarmUp`: its zone, and the splinters of its boat. */
export function tankWarmUp(): Mesh[] {
	return [new Mesh(lipGeometry, ZONE), new Mesh(lipGeometry, LIP), new Mesh(poolGeometry(), POOL), new Mesh(model().glass, GLASS), new InstancedMesh(model().plank, materials.vertex, 1)];
}

/** The lamp's glass is drawn unlit, so it is the one thing on the river that no dark hides. */
const GLASS = new MeshBasicMaterial({ vertexColors: true });
const POOL = new MeshBasicMaterial({ color: 0xff9a3c, vertexColors: true, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false });
// Pale, and a pale line inside the red rim: red on grass is one grey without colour, and these are lit in the darkest room.
const ZONE = new MeshBasicMaterial({ color: 0xffb98a, transparent: true, opacity: 0.42, depthWrite: false, fog: false });
const LIP = new MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
const lipGeometry = new RingGeometry(0.93, 0.965, 48);
/** Bright in the middle, nothing at the edge. */
const poolGeometry = once(() => {
	const g = new CircleGeometry(1, 28);
	const colour = new Float32Array(g.getAttribute('position').count * 3);
	colour.fill(1, 0, 3);
	g.setAttribute('color', new BufferAttribute(colour, 3));
	return g;
});

/** Height the crab's body turns about when struck, and how hard it takes a blow: it is far heavier than a rusher. */
const MIDDLE = 0.7;
const HEFT = 0.15;
const SPLINTERS = 11;
const SPLINTER_LIFE = 0.95;
/** The heir's body, which the slam only has to touch: the ring marks where standing is safe. */
const HEIR_RADIUS = 0.45;

/** What each part does in a pose. Angles in radians; `tilt` and `raise` are negative going up. */
interface Pose {
	/** Height of the body: down on its belly, or up on its toes. */
	lift: number;
	/** The whole crab rocking back. */
	pitch: number;
	/** The big claw, up over the boat or down on the ground. */
	raise: number;
	/** The big claw folded across its face. */
	fold: number;
	/** The boat, hinged at its stern. */
	tilt: number;
	/** How quickly the parts get there, per second. */
	rate: number;
}

const POSE = {
	/** Asleep under its boat: from a few steps off, a wreck with a lamp on it. */
	sleep: { lift: -0.44, pitch: 0, raise: 0.12, fold: 0.7, tilt: 0, rate: 5 },
	walk: { lift: 0, pitch: 0, raise: -0.2, fold: 0, tilt: -0.05, rate: 7 },
	/** Holding the boat down hard: a dash strike won't shift it. */
	brace: { lift: -0.26, pitch: 0.05, raise: 0, fold: 0.85, tilt: 0.03, rate: 16 },
	rear: { lift: 0.2, pitch: -0.26, raise: -1.95, fold: -0.6, tilt: -0.08, rate: 7 },
	slam: { lift: -0.08, pitch: 0.2, raise: 0.3, fold: 0.15, tilt: -0.1, rate: 45 },
	/** The claw stuck fast, and the boat gaping: strike now. */
	stuck: { lift: -0.12, pitch: 0.12, raise: 0.28, fold: 0.15, tilt: -0.5, rate: 14 },
	bare: { lift: -0.2, pitch: 0, raise: 0.2, fold: -0.7, tilt: -2.05, rate: 11 },
	haul: { lift: -0.1, pitch: 0, raise: 0, fold: 0.4, tilt: 0, rate: 16 },
} satisfies Record<string, Pose>;

/** The pose a tank's brain calls for. */
export function poseFor(b: Pick<Brain, 'state' | 'timer' | 'steady' | 'tuning'>): keyof typeof POSE {
	switch (b.state) {
		case 'spawning':
		case 'idle':
			return 'sleep';
		case 'telegraph':
			return 'rear';
		case 'lunge':
			return 'slam';
		case 'recover':
			return b.timer > 0.2 ? 'stuck' : 'walk';
		case 'open':
			return b.timer > b.tuning.armour!.close ? 'bare' : 'haul';
		default:
			return b.steady > 0 ? 'brace' : 'walk';
	}
}

export interface TankView extends EnemyView {
	/** Take the pose its brain is in. */
	follow(b: Brain): void;
	/** A dash strike knocked the boat off: strakes fly along `direction`, and it goes back on in worse repair. */
	breakOpen(direction: { x: number; z: number }, breaks: number): void;
}

/** The slam's ring: how far ahead it lies, where standing is safe, and how wide it opens before it closes on that. */
export function slamRing(tuning: EnemyTuning): { reach: number; safe: number; opens: number } {
	const melee = tuning.melee!;
	const safe = melee.hitRadius + HEIR_RADIUS;
	// The blow lands half way through the lunge, that much further on.
	return { reach: (melee.ahead ?? 0) + (melee.lungeSpeed * melee.lungeTime) / 2, safe, opens: safe + 1.4 };
}

/** Where a slam being wound up will land, and how wide its ring opens. Null when it isn't winding one up. */
export function slamAim(brain: Pick<Brain, 'state' | 'x' | 'z' | 'fx' | 'fz'>, tuning: EnemyTuning): { x: number; z: number; r: number } | null {
	if (brain.state !== 'telegraph') return null;
	const { reach, opens } = slamRing(tuning);
	return { x: brain.x + brain.fx * reach, z: brain.z + brain.fz * reach, r: opens };
}

/**
 * The keelback on screen (#570). Its fight reads by shape: the claw goes up over the boat, comes down
 * and sticks, and the boat gapes until it has it back. The ring on the ground is where the slam lands.
 */
export function createTankView(tuning: EnemyTuning): TankView {
	const m = model();
	const group = new Group();
	group.name = 'enemy:tank';
	const flesh = withAir(materials.vertex.clone(), 'figure');
	const wood = withAir(materials.vertex.clone(), 'figure');
	const struck = new Group();
	group.add(struck);
	const figure = new Group();
	struck.add(figure);
	const reaction = new Reaction(struck, group, MIDDLE);

	const piece = (p: Inked, material: MeshStandardMaterial): Group => inked(p, material);
	const crab = piece(m.crab, flesh);
	const claw = piece(m.claw, flesh);
	claw.position.set(...KEELBACK.shoulder);
	claw.scale.setScalar(1.18);
	const legs = m.legs.map((g) => {
		const leg = new Mesh(g, flesh);
		leg.name = 'enemy:leg';
		leg.userData.noCutaway = true;
		return leg;
	});
	/** Hinged at the stern, so the boat tips back off the crab like a lid. */
	const hinge = new Group();
	const [rx, ry, rz] = KEELBACK.rest;
	const [sx, sy, sz] = KEELBACK.stern;
	hinge.position.set(rx + sx, ry + sy, rz + sz);
	const boat = new Group();
	boat.position.set(-sx, -sy, -sz);
	hinge.add(boat);
	const hulls = m.hulls.map((h) => piece(h, wood));
	hulls.forEach((h, i) => (h.visible = i === 0));
	const lamp = new Group();
	lamp.position.set(...KEELBACK.lamp);
	const frame = new Mesh(m.lamp, wood);
	const glass = new Mesh(m.glass, GLASS);
	for (const part of [frame, glass]) part.userData.noCutaway = true;
	lamp.add(frame, glass);
	boat.add(...hulls, lamp);
	figure.add(crab, claw, ...legs, hinge);

	const flat = (mesh: Mesh, y: number) => {
		mesh.rotation.x = -Math.PI / 2;
		mesh.position.y = y;
		return mesh;
	};
	const shadow = flat(new Mesh(shadowGeometry, SHADOW), 0.015);
	shadow.scale.set(0.95, 1.15, 1);
	const pool = flat(new Mesh(poolGeometry(), POOL), 0.02);
	pool.position.z = 1.1;
	const { reach, safe, opens } = slamRing(tuning);
	const zone = flat(new Mesh(shadowGeometry, ZONE), RING_Y - 0.005);
	const rim = flat(new Mesh(ringGeometry, TELL), RING_Y);
	const lip = flat(new Mesh(lipGeometry, LIP), RING_Y + 0.002);
	const ring = flat(new Mesh(ringGeometry, TELL), RING_Y + 0.005);
	for (const part of [zone, rim, lip, ring]) {
		part.position.z = reach;
		// Over the fight's drawn strokes: a warning is never hidden by an effect.
		part.renderOrder = WARNING_ORDER;
		part.visible = false;
	}
	rim.scale.setScalar(safe);
	lip.scale.setScalar(safe);
	group.add(shadow, pool, zone, rim, lip, ring);

	const splinters = new InstancedMesh(m.plank, materials.vertex, SPLINTERS);
	splinters.name = 'enemy:splinters';
	splinters.visible = false;
	splinters.frustumCulled = false;
	splinters.userData.noCutaway = true;
	group.add(splinters);
	const flying = Array.from({ length: SPLINTERS }, () => ({ at: new Vector3(), v: new Vector3(), turn: new Euler(), spin: new Vector3() }));
	let splinterLeft = 0;
	const burst = (x: number, z: number) => {
		// `x`, `z` in the crab's own space. Spread by index: the same burst every time, evenly round.
		flying.forEach((f, i) => {
			const a = i * 2.4;
			f.at.set(Math.sin(a) * 0.5, 0.9 + (i % 3) * 0.18, Math.cos(a) * 0.8);
			f.v.set(Math.sin(a) * 2.4 + x * 3.6, 4.2 + (i % 4) * 0.9, Math.cos(a) * 2.4 + z * 3.6);
			f.turn.set(a, a * 1.7, a * 0.6);
			f.spin.set(7 + (i % 3) * 3, 5 - (i % 4) * 3, 6 - (i % 5) * 3);
		});
		splinterLeft = SPLINTER_LIFE;
		splinters.visible = true;
	};
	const matrix = new Matrix4();
	const turn = new Quaternion();
	const size = new Vector3();
	const fly = (dt: number) => {
		if (splinterLeft <= 0) return;
		splinterLeft -= dt;
		splinters.visible = splinterLeft > 0;
		flying.forEach((f, i) => {
			f.v.y -= 16 * dt;
			f.at.addScaledVector(f.v, dt);
			if (f.at.y < 0.06) {
				f.at.y = 0.06;
				f.v.set(f.v.x * 0.55, Math.abs(f.v.y) * 0.3, f.v.z * 0.55);
				f.spin.multiplyScalar(0.4);
			}
			f.turn.set(f.turn.x + f.spin.x * dt, f.turn.y + f.spin.y * dt, f.turn.z + f.spin.z * dt);
			splinters.setMatrixAt(i, matrix.compose(f.at, turn.setFromEuler(f.turn), size.setScalar(Math.min(1, splinterLeft / 0.25))));
		});
		splinters.instanceMatrix.needsUpdate = true;
	};

	const now: Pose = { ...POSE.sleep };
	let want: Pose = POSE.sleep;
	let name: keyof typeof POSE = 'sleep';
	let telegraph: number | null = null;
	let flashLeft = 0;
	let shrugLeft = 0;
	let dying = -1;
	let fallen = false;
	let clock = 0;
	let walked = 0;
	let gait = 0;
	let still = 1;
	let lastX: number | null = null;
	let lastZ = 0;
	let swing = 0;

	return {
		group,
		get dust() {
			return reaction.dust;
		},
		follow(b) {
			name = poseFor(b);
			want = POSE[name];
		},
		setTelegraph(progress) {
			telegraph = progress;
			zone.visible = rim.visible = lip.visible = ring.visible = progress !== null;
			if (progress === null) return;
			// The zone fills as the ring closes on its rim: full is when it lands.
			zone.scale.setScalar(Math.max(0.01, safe * progress));
			ring.scale.setScalar(safe + (1 - progress) * (opens - safe));
		},
		/** Only a bare crab is ever flashed: its boat takes the rest (`shrug`). */
		flash(blow) {
			flashLeft = FLASH;
			if (blow) reaction.hit({ ...blow, knockback: blow.knockback * HEFT });
		},
		shrug() {
			shrugLeft = SHRUG.time;
		},
		breakOpen({ x, z }, breaks) {
			const { x: fx, z: fz } = { x: Math.sin(group.rotation.y), z: Math.cos(group.rotation.y) };
			burst(x * fz - z * fx, x * fx + z * fz);
			hulls.forEach((h, i) => (h.visible = i === Math.min(breaks, hulls.length - 1)));
			swing = 1.2;
		},
		animate(realDt, spawnProgress, frozen = false) {
			clock += realDt;
			flashLeft = Math.max(0, flashLeft - realDt);
			shrugLeft = Math.max(0, shrugLeft - realDt);
			applyFlash(flesh, flashLeft > 0, telegraph);
			fly(realDt);

			const k = 1 - Math.exp(-want.rate * realDt);
			for (const key of ['lift', 'pitch', 'raise', 'fold', 'tilt'] as const) now[key] += (want[key] - now[key]) * k;

			const moved = lastX === null ? 0 : Math.hypot(group.position.x - lastX, group.position.z - lastZ);
			lastX = group.position.x;
			lastZ = group.position.z;
			still = moved > 0.001 ? 0 : still + realDt;
			walked += Math.min(moved, 3 * Math.max(realDt, 1 / 60));
			gait += ((still < 0.12 ? 1 : 0) - gait) * Math.min(1, realDt * 10);
			// A heavy tread: each set of legs lifts in turn and the boat rolls over it.
			const step = walked * 5.2;
			legs.forEach((leg, i) => {
				const s = Math.sin(step + i * Math.PI);
				leg.rotation.y = s * 0.16 * gait;
				leg.position.y = Math.max(0, Math.cos(step + i * Math.PI)) * 0.12 * gait;
			});

			const held = name === 'rear' ? (telegraph ?? 0) : 0;
			// Straining at the top of the lift, panting while it is bare.
			const shiver = held > 0.55 ? Math.sin(clock * 55) * 0.03 : 0;
			const pant = name === 'bare' || name === 'stuck' ? Math.sin(clock * 11) * 0.035 : Math.sin(clock * 2.2) * 0.012;
			figure.position.y = now.lift + Math.abs(Math.sin(step)) * 0.06 * gait + pant;
			// Its legs keep the ground when the body leaves it.
			for (const leg of legs) leg.position.y -= Math.max(0, now.lift);
			figure.rotation.x = now.pitch;
			figure.rotation.z = shrugLean(shrugLeft) * 0.4 + Math.sin(step) * 0.035 * gait;
			claw.rotation.set(now.raise + shiver, -now.fold, 0);
			hinge.rotation.set(now.tilt, 0, name === 'bare' ? Math.sin(clock * 9) * 0.03 : 0);

			swing = Math.max(0.12 + 0.2 * gait, swing - realDt * 0.8);
			lamp.rotation.set(-now.pitch - now.tilt * 0.8 + Math.sin(clock * 4.1) * swing * 0.5, 0, Math.sin(clock * 3.3) * swing);
			// It burns up as the claw goes up: size and light, not hue.
			const flare = held * held;
			glass.scale.set(1 + flare * 0.9, 1 + flare * 0.35, 1 + flare * 0.9);
			pool.scale.setScalar((1.7 + flare * 1.1) * (1 + Math.sin(clock * 13) * 0.02));

			if (dying >= 0) {
				dying += realDt;
				// Thrown on its back and gone to dust while the last of its boat is still coming down.
				fallen ||= !reaction.update(realDt, frozen);
				if (reaction.dust) spend(flesh, shadow);
				pool.visible = !reaction.dust;
				figure.visible = !fallen;
				return !fallen || dying < SPLINTER_LIFE;
			}
			reaction.update(realDt, frozen);
			figure.scale.setScalar(0.3 + 0.7 * Math.min(1, spawnProgress));
			return true;
		},
		die(blow = NO_BLOW, room = 0) {
			dying = 0;
			this.setTelegraph(null);
			flashLeft = FLASH;
			shrugLeft = 0;
			figure.scale.setScalar(1);
			reaction.kill(blow, room);
			burst(0, 0);
			hinge.visible = false;
		},
		dispose() {
			flesh.dispose();
			wood.dispose();
			splinters.dispose();
		},
	};
}

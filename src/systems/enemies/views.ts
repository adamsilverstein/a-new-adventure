import {
	BackSide,
	CircleGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	type MeshStandardMaterial,
	RingGeometry,
	type BufferGeometry,
} from 'three';
import { CASTER_ORB, casterModel, critterModel, HIP, rusherModel } from '@art/creatures/index';
import { flameGeometry } from '@art/loot';
import { materials } from '@art/materials';
import { hiddenShape } from './hidden';
import type { EnemyKind } from './tuning';

/**
 * Enemy visuals on the models in src/art/creatures. Readability rules from
 * 05-feel-art-audio: cool outline on every enemy, red tell before attacking.
 * The tell is also a closing ring and a squash, so it reads without colour.
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
export const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false });
export const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const SHOT = new MeshBasicMaterial({ color: 0xffa468, vertexColors: true });
/** A bolt the heir sent back: pale and bigger, so it reads as turned without colour. */
const SHOT_RETURNED = new MeshBasicMaterial({ color: 0xdcebff, vertexColors: true });
export const ringGeometry = new RingGeometry(0.92, 1, 40);
export const shadowGeometry = new CircleGeometry(1, 20);
const shotGeometry = flameGeometry();

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;

export interface EnemyView {
	group: Group;
	/** 0..1 through the wind-up, or null when not winding up. */
	setTelegraph(progress: number | null): void;
	/** Brief white flash on a hit. */
	flash(): void;
	/** A hit it shrugged off: a shake of the shoulders, no flash, and the tell keeps going. */
	shrug(): void;
	/** Show its shape through what stands in front of it, red through a wind-up, or pale if `colourSafe`. Call after `setTelegraph`. */
	hidden?(on: boolean, colourSafe?: boolean): void;
	/** Real-time animation: flash fade, spawn fade-in, death pop. Returns false once a death pop has finished. */
	animate(realDt: number, spawnProgress: number): boolean;
	die(): void;
	dispose(): void;
}

/** Build on first use, then share: every body of a kind draws the same geometry, so views never dispose it. */
export function once<T>(make: () => T): () => T {
	let made: T | undefined;
	return () => (made ??= make());
}

const MODELS = { rusher: once(() => rusherModel()), 'weak-rusher': once(() => rusherModel(true)), caster: once(() => casterModel()) };
const critter = once(() => critterModel());

/** A model in its own material, inside its cool outline. */
export function inked(model: { body: BufferGeometry; outline: BufferGeometry }, material: MeshStandardMaterial): Group {
	const g = new Group();
	const body = new Mesh(model.body, material);
	body.castShadow = true;
	const outline = new Mesh(model.outline, OUTLINE);
	// An enemy between the camera and the heir is the fight: camera/ must never fade it, or its tell with it.
	for (const m of [body, outline]) m.userData.noCutaway = true;
	g.add(outline, body);
	return g;
}

/** Build every model up front, so the first room with a new enemy doesn't hitch. */
export function prepareEnemyModels(): void {
	for (const model of Object.values(MODELS)) model();
	critter();
}

/** Radians of leg swing per metre walked, and the furthest a leg swings. */
const STRIDE = 5.5;
const SWING = 0.65;
/** Fastest walk the legs keep up with, m/s: a lunge or a knockback shouldn't make them blur. */
const TOP_WALK = 4.5;
/** Seconds without moving before the legs settle. Longer than an ordinary hit-stop, or the gap between steps in slow motion. */
const SETTLE = 0.12;

/** Seconds a shrugged-off hit shakes the body for, and how far it leans, in radians. */
export const SHRUG = { time: 0.22, lean: 0.38 } as const;

/** The lean of the shake with `left` seconds to go: twice across, dying away, and upright at the end. */
export function shrugLean(left: number): number {
	const t = Math.max(0, left) / SHRUG.time;
	return Math.sin((1 - t) * Math.PI * 4) * SHRUG.lean * t;
}

/** The two things that light a body from inside: the white of a hit, else the red of a wind-up, pulsing faster as the attack nears. */
export function applyFlash(body: MeshStandardMaterial, flashing: boolean, telegraph: number | null): void {
	body.emissive.setHex(flashing ? FLASH_WHITE : telegraph !== null ? TELL_RED : 0x000000);
	body.emissiveIntensity = flashing || telegraph === null ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(telegraph * telegraph * 18));
}

/** The kinds drawn here. The tank has a view of its own (tank-view.ts). */
export type PlainKind = Exclude<EnemyKind, 'tank'>;

export function createEnemyView(kind: PlainKind, radius: number, tellRadius: number): EnemyView {
	const group = new Group();
	group.name = `enemy:${kind}`;
	// Its own copy of the shared vertex-coloured material, so the tell and the flash tint only this one.
	const body = materials.vertex.clone();
	const pose = new Group();
	group.add(pose);
	const legs: Mesh[] = [];
	const through = hiddenShape(MODELS[kind]());

	if (kind === 'caster') {
		pose.add(inked(MODELS.caster(), body).add(through.group));
	} else {
		const model = MODELS[kind]();
		const figure = inked(model, body).add(through.group);
		figure.scale.setScalar(kind === 'weak-rusher' ? 0.85 : 1);
		model.legs.forEach((geometry, i) => {
			const leg = new Mesh(geometry, body);
			// No shadow of its own: it stands in the body's, and each one is another draw call.
			leg.name = 'enemy:leg';
			leg.userData.noCutaway = true;
			leg.position.set(i ? HIP[0] : -HIP[0], HIP[1], HIP[2]);
			legs.push(leg);
			figure.add(leg);
		});
		pose.add(figure);
	}
	let lastX: number | null = null;
	let lastZ = 0;
	let walked = 0;
	/** Seconds since the last move. Positions change on simulation steps, not on every rendered frame. */
	let still = SETTLE;
	/** 0 standing to 1 in full stride. */
	let gait = 0;
	const walk = (dt: number) => {
		const moved = lastX === null ? 0 : Math.hypot(group.position.x - lastX, group.position.z - lastZ);
		lastX = group.position.x;
		lastZ = group.position.z;
		still += dt;
		if (moved > 0.001) {
			// Time spent standing (a wind-up) doesn't count, or the lunge after it would skip a stride.
			walked += Math.min(moved, TOP_WALK * (still < SETTLE ? still : dt)) * STRIDE;
			still = 0;
		}
		gait += ((still < SETTLE ? 1 : 0) - gait) * Math.min(1, dt * 12);
		legs.forEach((leg, i) => (leg.rotation.x = Math.sin(walked + i * Math.PI) * SWING * gait));
		pose.position.y = Math.abs(Math.sin(walked)) * 0.05 * gait;
	};

	// Caster's charging orb, held out in front.
	const orb = new Mesh(shotGeometry, SHOT);
	orb.name = 'enemy:orb';
	orb.visible = kind === 'caster';
	orb.scale.setScalar(0.12);
	orb.position.set(...CASTER_ORB);
	// Held still, its flames rise.
	orb.rotation.x = Math.PI / 2;
	pose.add(orb);

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.setScalar(radius * 1.1);
	group.add(shadow);

	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);

	let flashLeft = 0;
	let shrugLeft = 0;
	let telegraph: number | null = null;
	let dying = -1;

	return {
		group,
		setTelegraph(progress) {
			telegraph = progress;
			ring.visible = progress !== null;
			if (progress === null) {
				pose.scale.set(1, 1, 1);
				if (kind === 'caster') orb.scale.setScalar(0.12);
				return;
			}
			// Closing ring: starts wide, lands on the body when the attack fires.
			const r = tellRadius + (1 - progress) * 1.2;
			ring.scale.setScalar(r);
			if (kind === 'caster') orb.scale.setScalar(0.12 + 0.18 * progress);
			else pose.scale.set(1 + 0.15 * progress, 1 - 0.2 * progress, 1 + 0.15 * progress);
		},
		flash() {
			flashLeft = 0.09;
		},
		shrug() {
			shrugLeft = SHRUG.time;
		},
		hidden(on, colourSafe) {
			through.show(on, telegraph !== null, colourSafe);
		},
		animate(realDt, spawnProgress) {
			if (flashLeft > 0) flashLeft -= realDt;
			applyFlash(body, flashLeft > 0, telegraph);
			shrugLeft = Math.max(0, shrugLeft - realDt);
			pose.rotation.z = shrugLean(shrugLeft);
			if (legs.length) walk(realDt);
			if (dying >= 0) {
				dying += realDt;
				const t = dying / 0.18;
				group.scale.setScalar(t < 0.35 ? 1 + t * 0.6 : Math.max(0, 1.2 * (1 - (t - 0.35) / 0.65)));
				return t < 1;
			}
			const s = Math.min(1, spawnProgress);
			group.scale.setScalar(0.3 + 0.7 * s);
			return true;
		},
		die() {
			dying = 0;
			through.show(false, false);
			ring.visible = false;
			flashLeft = 0.09;
		},
		dispose() {
			body.dispose();
		},
	};
}

const WING = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.6, side: DoubleSide, depthWrite: false });
/** Hover height of a critter's body centre. */
const CRITTER_Y = 0.75;

/**
 * A swarm critter (#57): a banded hornet with its needle along +z and blurred
 * wings, hovering over its own shadow. Same cool outline as every enemy. The
 * tell is the group bunching, plus a buzz (jitter and faster wings) and the
 * red pulse, so it reads without colour.
 */
export function createCritterView(radius: number, phase = 0): EnemyView {
	const group = new Group();
	group.name = 'enemy:swarm';
	const body = materials.vertex.clone();
	const pose = new Group();
	pose.position.y = CRITTER_Y;
	group.add(pose);
	const model = critter();
	const through = hiddenShape(model);
	const shell = inked(model, body).add(through.group);
	shell.scale.setScalar(radius);
	const wings = [-1, 1].map((side) => {
		const pivot = new Group();
		pivot.position.set(side * radius * 0.25, radius * 0.6, radius * 0.1);
		const wing = new Mesh(model.wing, WING);
		// Mirrored for the left; the wing material draws both sides.
		wing.scale.set(side * radius, radius, radius);
		pivot.add(wing);
		return { pivot, side };
	});
	pose.add(shell, ...wings.map((w) => w.pivot));

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.setScalar(radius * 0.9);
	group.add(shadow);

	let flashLeft = 0;
	let shrugLeft = 0;
	let telegraph: number | null = null;
	let dying = -1;
	/** Offset per critter so a swarm's wings don't beat in lockstep. */
	let clock = phase;

	return {
		group,
		setTelegraph(progress) {
			telegraph = progress;
		},
		flash() {
			flashLeft = 0.09;
		},
		shrug() {
			shrugLeft = SHRUG.time;
		},
		hidden(on, colourSafe) {
			through.show(on, telegraph !== null, colourSafe);
		},
		animate(realDt, spawnProgress) {
			clock += realDt;
			shrugLeft = Math.max(0, shrugLeft - realDt);
			pose.rotation.z = shrugLean(shrugLeft);
			if (flashLeft > 0) flashLeft -= realDt;
			if (flashLeft > 0) {
				body.emissive.setHex(FLASH_WHITE);
				body.emissiveIntensity = 1;
			} else if (telegraph !== null) {
				body.emissive.setHex(TELL_RED);
				body.emissiveIntensity = 0.5 + 0.5 * Math.abs(Math.sin(telegraph * telegraph * 22));
			} else {
				body.emissive.setHex(0x000000);
				body.emissiveIntensity = 1;
			}
			// Wings blur faster and the body shivers while buzzing before a nip.
			const buzz = telegraph !== null;
			const flap = Math.sin(clock * (buzz ? 70 : 38)) * 0.7;
			for (const w of wings) w.pivot.rotation.z = w.side * flap;
			const jitter = buzz ? 0.05 + 0.05 * (telegraph ?? 0) : 0;
			pose.position.set(
				jitter * Math.sin(clock * 91),
				CRITTER_Y + 0.08 * Math.sin(clock * 5) + jitter * Math.sin(clock * 77),
				jitter * Math.cos(clock * 83),
			);
			if (dying >= 0) {
				dying += realDt;
				const t = dying / 0.14;
				group.scale.setScalar(t < 0.35 ? 1 + t * 0.9 : Math.max(0, 1.3 * (1 - (t - 0.35) / 0.65)));
				return t < 1;
			}
			group.scale.setScalar(0.3 + 0.7 * Math.min(1, spawnProgress));
			return true;
		},
		die() {
			dying = 0;
			through.show(false, false);
			flashLeft = 0.09;
		},
		dispose() {
			body.dispose();
		},
	};
}

/** The swarm's group tell on the ground: a ring closing on the bunch. */
export interface SwarmTellView {
	group: Group;
	/** 0..1 through the tell at (x, z), or null when not telling. */
	set(progress: number | null, x: number, z: number): void;
}

export function createSwarmTellView(): SwarmTellView {
	const group = new Group();
	group.name = 'enemy:swarm-tell';
	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	group.add(ring);
	group.visible = false;
	return {
		group,
		set(progress, x, z) {
			group.visible = progress !== null;
			if (progress === null) return;
			group.position.set(x, 0, z);
			ring.scale.setScalar(1.3 + (1 - progress) * 1.4);
		},
	};
}

export interface ShotView {
	group: Group;
	/** Turn to fly along (dx, dz), its flames behind it. */
	face(dx: number, dz: number): void;
	/** Switch to the returned look. */
	setDeflected(): void;
}

export function createShotView(radius: number): ShotView {
	const group = new Group();
	group.name = 'enemy:projectile';
	const ball = new Mesh(shotGeometry, SHOT);
	// Returned, it grows to the size the camera starts fading things at.
	ball.userData.noCutaway = true;
	ball.scale.setScalar(radius);
	ball.position.y = 1;
	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.02;
	shadow.scale.setScalar(radius);
	group.add(ball, shadow);
	return {
		group,
		face(dx, dz) {
			ball.rotation.y = Math.atan2(dx, dz);
		},
		setDeflected() {
			ball.material = SHOT_RETURNED;
			ball.scale.setScalar(radius * 1.35);
		},
	};
}

import { withAir } from '@art/look/atmosphere';
import {
	BackSide,
	CircleGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	type MeshStandardMaterial,
	type Object3D,
	RingGeometry,
	type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CASTER_ORB, casterModel, critterModel, HIP, rusherModel, stolenCape } from '@art/creatures/index';
import { flameGeometry } from '@art/loot';
import { materials } from '@art/materials';
import { hiddenShape } from './hidden';
import { WARNING_ORDER } from '@art/strokes';
import { type Blow, Reaction } from './reaction';
import type { EnemyKind } from './tuning';

/**
 * Enemy visuals on the models in src/art/creatures. Readability rules from
 * 05-feel-art-audio: cool outline on every enemy, red tell before attacking.
 * The tell is also a closing ring and a squash, so it reads without colour.
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
export const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false, fog: false });
export const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const SHOT = new MeshBasicMaterial({ color: 0xffa468, vertexColors: true });
/** A bolt the heir sent back: pale and bigger, so it reads as turned without colour. */
const SHOT_RETURNED = new MeshBasicMaterial({ color: 0xdcebff, vertexColors: true });
/** Stands for every enemy's body, each its own copy: figures are lit apart from the scenery, so with their own shader (#573). */
const FIGURE = withAir(materials.vertex.clone(), 'figure');
export const ringGeometry = new RingGeometry(0.92, 1, 40);
export const shadowGeometry = new CircleGeometry(1, 20);
const shotGeometry = flameGeometry();

/** Clear of a forest stream's water, which lies at 0.04 (world/build.ts) and would hide a lower ring. */
export const RING_Y = 0.07;
const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;
/** Seconds a struck body shows white: two or three frames, so the recoil it covers can be seen. */
export const FLASH = 0.045;
/** A beaten body as it goes to dust. */
const SPENT = 0x2a2334;

export interface EnemyView {
	group: Group;
	/** 0..1 through the wind-up, or null when not winding up. */
	setTelegraph(progress: number | null): void;
	/** A hit that staggers it: a brief white flash, and rocked back along the blow. */
	flash(blow?: Blow): void;
	/** A hit it shrugged off: a shake of the shoulders, no flash, and the tell keeps going. */
	shrug(): void;
	/** Metres off the ground, for the jump of one that hears the alarm (#615). Its shadow stays down. */
	lift?(height: number): void;
	/** Show its shape through what stands in front of it, red through a wind-up, or pale if `colourSafe`. Call after `setTelegraph`. */
	hidden?(on: boolean, colourSafe?: boolean): void;
	/** Real-time animation: flash fade, spawn fade-in, recoil, death. `frozen` in a hit pause. Returns false once a death has finished. */
	animate(realDt: number, spawnProgress: number, frozen?: boolean): boolean;
	/** True once a beaten body has come down and is turning to dust. */
	readonly dust: boolean;
	/** Thrown along the killing blow, at most `room` metres. */
	die(blow?: Blow, room?: number): void;
	/** Take the stolen cape off, still in its place in the world, for `LooseCape` to finish. Null when it wears none. */
	loosen?(): Mesh | null;
	dispose(): void;
}

/** Build on first use, then share: every body of a kind draws the same geometry, so views never dispose it. */
export function once<T>(make: () => T): () => T {
	let made: T | undefined;
	return () => (made ??= make());
}

const MODELS = { rusher: once(() => rusherModel()), 'weak-rusher': once(() => rusherModel(true)), caster: once(() => casterModel()) };
const critter = once(() => critterModel());
const CAPES = { rusher: once(() => stolenCape('rusher')), caster: once(() => stolenCape('caster')) };
/** A body's outline with the cape's in it, so the cape's costs no drawing of its own. */
const CAPED = {
	rusher: once(() => mergeGeometries([MODELS.rusher().outline, CAPES.rusher().outline])),
	caster: once(() => mergeGeometries([MODELS.caster().outline, CAPES.caster().outline])),
};
/** How much bigger the one wearing an heir's cape is drawn (#638). Its reach and its body stay those of its kind. */
export const THIEF_SIZE = 1.15;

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
	for (const caped of Object.values(CAPED)) caped();
}

/**
 * One of each material an enemy first shows in the middle of a fight, at no size. Drawn for real on a room's first
 * frames, so no shader is built on a warning or a hit: building one there held the frame up for 10-20 ms.
 * guardian/'s rings match `TELL`, so they are ready too.
 */
export function createWarmUp(...more: Mesh[]): Group {
	const group = new Group();
	group.name = 'enemy:warm-up';
	group.add(...[TELL, SHADOW, OUTLINE].map((m) => new Mesh(ringGeometry, m)), ...[SHOT, SHOT_RETURNED].map((m) => new Mesh(shotGeometry, m)), new Mesh(critter().wing, WING), new Mesh(critter().body, FIGURE), ...hiddenShape(critter()).hulls, ...more);
	for (const mesh of group.children) {
		mesh.scale.setScalar(0);
		mesh.frustumCulled = false;
		mesh.userData.noCutaway = true;
	}
	group.visible = false;
	return group;
}

/** One of each look, for its shaders to be built before the first is met. Never disposed, so they stay built. */
export function enemyFirsts(): Object3D[] {
	return [createEnemyView('caster', 0.5, 1), createEnemyView('rusher', 0.5, 1), createCritterView(0.3), createSwarmTellView(), createShotView(0.2)].map((v) => v.group);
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

/** Height a walking enemy's body turns about when struck. */
const MIDDLE = 0.6;
export const NO_BLOW: Blow = { x: 0, z: 1, knockback: 0 };

/** A beaten body's last drawings: a dark shape in the dust, with no shadow. */
export function spend(body: MeshStandardMaterial, shadow: Mesh): void {
	body.color.setHex(SPENT);
	shadow.visible = false;
}

/** The two things that light a body from inside: the white of a hit, else the red of a wind-up, pulsing faster as the attack nears. */
export function applyFlash(body: MeshStandardMaterial, flashing: boolean, telegraph: number | null): void {
	body.emissive.setHex(flashing ? FLASH_WHITE : telegraph !== null ? TELL_RED : 0x000000);
	body.emissiveIntensity = flashing || telegraph === null ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(telegraph * telegraph * 18));
}

/** The stolen cape's own light at rest, so it is red in the dark of the river too (#725): steady, and far under a wind-up's. */
const CAPE_GLOW = { color: 0xb82010, strength: 0.15 } as const;

function lightCape(cloth: MeshStandardMaterial, telegraph: number | null): void {
	applyFlash(cloth, false, telegraph);
	if (telegraph !== null) return;
	cloth.emissive.setHex(CAPE_GLOW.color);
	cloth.emissiveIntensity = CAPE_GLOW.strength;
}

/** The kinds drawn here. The tank has a view of its own (tank-view.ts). */
export type PlainKind = Exclude<EnemyKind, 'tank'>;

/** `thief` wears a fallen heir's cape. */
export function createEnemyView(kind: PlainKind, radius: number, tellRadius: number, thief = false): EnemyView {
	const group = new Group();
	group.name = `enemy:${kind}`;
	// Its own copy of the shared vertex-coloured material, so the tell and the flash tint only this one.
	const body = withAir(materials.vertex.clone(), 'figure');
	const struck = new Group();
	group.add(struck);
	const size = new Group();
	struck.add(size);
	const pose = new Group();
	size.add(pose);
	const reaction = new Reaction(struck, group, MIDDLE);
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
	let cape: Mesh | null = null;
	/** Its own material: cloth shows both sides. Lit as the heir is, since an enemy's pale edge washes the red out. It brightens in a wind-up and at no other time, not even when hit: here red says a blow is coming. */
	const cloth = thief ? withAir(materials.vertex.clone(), 'heir') : null;
	if (cloth) {
		cloth.side = DoubleSide;
		const wearer = kind === 'caster' ? 'caster' : 'rusher';
		pose.traverse((o) => {
			if (o instanceof Mesh && o.geometry === MODELS[kind]().outline) o.geometry = CAPED[wearer]();
		});
		cape = new Mesh(CAPES[wearer]().cloth, cloth);
		cape.name = 'enemy:cape';
		cape.castShadow = true;
		cape.userData.noCutaway = true;
		pose.add(cape);
		size.scale.setScalar(THIEF_SIZE);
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
	ring.position.y = RING_Y;
	ring.visible = false;
	// Over the fight's drawn strokes: a warning is never hidden by an effect.
	ring.renderOrder = WARNING_ORDER;
	group.add(ring);

	let flashLeft = 0;
	let shrugLeft = 0;
	let telegraph: number | null = null;
	let lifted = 0;

	return {
		group,
		lift(height) {
			lifted = height;
		},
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
		get dust() {
			return reaction.dust;
		},
		flash(blow) {
			flashLeft = FLASH;
			if (blow) reaction.hit(blow);
		},
		shrug() {
			shrugLeft = SHRUG.time;
		},
		loosen() {
			const loose = cape;
			if (!loose || !cloth) return null;
			cape = null;
			applyFlash(cloth, false, null);
			loose.updateWorldMatrix(true, false);
			const at = loose.matrixWorld.clone();
			loose.removeFromParent();
			at.decompose(loose.position, loose.quaternion, loose.scale);
			const caped = CAPED[kind === 'caster' ? 'caster' : 'rusher']();
			pose.traverse((o) => {
				if (o instanceof Mesh && o.geometry === caped) o.geometry = MODELS[kind]().outline;
			});
			return loose;
		},
		hidden(on, colourSafe) {
			through.show(on, telegraph !== null, colourSafe);
		},
		animate(realDt, spawnProgress, frozen = false) {
			if (flashLeft > 0) flashLeft -= realDt;
			applyFlash(body, flashLeft > 0, telegraph);
			if (cloth) lightCape(cloth, telegraph);
			shrugLeft = Math.max(0, shrugLeft - realDt);
			pose.rotation.z = shrugLean(shrugLeft);
			if (legs.length) walk(realDt);
			else pose.position.y = 0;
			pose.position.y += lifted;
			const lasts = reaction.update(realDt, frozen);
			if (reaction.falling) {
				if (reaction.dust) spend(body, shadow);
				return lasts;
			}
			const s = Math.min(1, spawnProgress);
			group.scale.setScalar(0.3 + 0.7 * s);
			return true;
		},
		die(blow = NO_BLOW, room = 0) {
			telegraph = null;
			through.show(false, false);
			ring.visible = false;
			orb.visible = false;
			pose.scale.set(1, 1, 1);
			group.scale.setScalar(1);
			shrugLeft = 0;
			flashLeft = FLASH;
			reaction.kill(blow, room);
		},
		dispose() {
			body.dispose();
			// Once it is loose, the cape is `LooseCape`'s to dispose of.
			if (cape) cloth?.dispose();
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
	const body = withAir(materials.vertex.clone(), 'figure');
	const pose = new Group();
	pose.position.y = CRITTER_Y;
	const struck = new Group();
	group.add(struck);
	struck.add(pose);
	const reaction = new Reaction(struck, group, CRITTER_Y);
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
	/** Offset per critter so a swarm's wings don't beat in lockstep. */
	let clock = phase;
	let lifted = 0;

	return {
		group,
		lift(height) {
			lifted = height;
		},
		setTelegraph(progress) {
			telegraph = progress;
		},
		get dust() {
			return reaction.dust;
		},
		flash(blow) {
			flashLeft = FLASH;
			if (blow) reaction.hit(blow);
		},
		shrug() {
			shrugLeft = SHRUG.time;
		},
		hidden(on, colourSafe) {
			through.show(on, telegraph !== null, colourSafe);
		},
		animate(realDt, spawnProgress, frozen = false) {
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
				CRITTER_Y + lifted + 0.08 * Math.sin(clock * 5) + jitter * Math.sin(clock * 77),
				jitter * Math.cos(clock * 83),
			);
			const lasts = reaction.update(realDt, frozen);
			if (reaction.falling) {
				if (reaction.dust) spend(body, shadow);
				return lasts;
			}
			group.scale.setScalar(0.3 + 0.7 * Math.min(1, spawnProgress));
			return true;
		},
		die(blow = NO_BLOW, room = 0) {
			telegraph = null;
			through.show(false, false);
			group.scale.setScalar(1);
			shrugLeft = 0;
			flashLeft = FLASH;
			reaction.kill(blow, room);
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
	ring.position.y = RING_Y;
	ring.renderOrder = WARNING_ORDER;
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

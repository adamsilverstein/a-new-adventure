import type { GiftTier } from '@core/kingdom';
import type { HeirLook } from '@core/types';
import {
	BoxGeometry,
	Color,
	ConeGeometry,
	CylinderGeometry,
	DirectionalLight,
	Euler,
	Group,
	HemisphereLight,
	IcosahedronGeometry,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	Quaternion,
	Scene,
	TorusGeometry,
	Vector3,
} from 'three';
import { buildHeir, type HeirModel } from '../heir/build';
import type { BoneName } from '../heir/rig';
import { lumpy, Parts } from '../kit/parts';
import { vertexColourMaterial } from '../materials';
import { PALETTE } from '../palette';
import { buildShield, strapToArm } from '../shield';

/** Who is in the room, and what is handed on. `still` holds the moment of the gift: reduced motion. */
export interface HearthPeople {
	giver: HeirLook;
	heir: HeirLook;
	tier: GiftTier;
	still: boolean;
}

/**
 * The painted fireside (#589), a companion to the card's portrait: the family's room at night, the old heir in
 * the chair by the fire, the shield on their knees, and the young one who comes to take it. Its own scene,
 * lights and camera; the game's scene is untouched.
 */
export interface HearthStage {
	scene: Scene;
	camera: PerspectiveCamera;
	/** Put everyone where they are `share` (0 to 1) of the way through, and frame it for `aspect`. */
	pose(share: number, aspect: number): void;
	dispose(): void;
}

/** The moment a still shows: the shield between them, both holding it. */
export const STILL_AT = 0.62;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
/** 0 to 1 as `t` goes from a to b, eased. */
const over = (t: number, a: number, b: number) => ease((t - a) / (b - a));

const Q = new Quaternion();
const E = new Euler();

/** Turn a bone from its rest pose, as heir/clips.ts does. */
function turn(heir: HeirModel, bone: BoneName, x: number, y = 0, z = 0): void {
	Q.setFromEuler(E.set(x, y, z, 'YXZ'));
	heir.rig.bones[bone].quaternion.copy(heir.rig.rest[bone].quaternion).multiply(Q);
}

/** Where things stand. The room's back wall is at z = -1.7 and the camera looks in from +z. */
const FIRE = { x: -0.15, z: -1.45 };
const CHAIR = { x: -0.98, z: -0.3, turn: 0.95 };
const HEIR_FROM = { x: 2.6, z: 0.35 };
const HEIR_AT = { x: 0.3, z: 0.12 };
const SEAT_H = 0.44;
/** The fire's brightness at rest. */
const GLOW = 8;

function room(): Mesh {
	const p = new Parts(589);
	const back = -1.75;
	// Floorboards, plaster, and the timbers that hold the house up.
	for (let i = 0; i < 9; i++) p.add(new BoxGeometry(8, 0.06, 0.52), { color: 0x4a2c1a, top: i % 2 ? 0x6a4228 : 0x5c3822, tint: 0.14, at: [0, -0.03, back + 0.26 + i * 0.54] });
	p.add(new PlaneGeometry(9, 3.4), { color: 0x8a6a48, top: 0x6a4c38, tint: 0.05, at: [0, 1.7, back] });
	for (const x of [-3.1, -1.55, 1.3, 2.9]) p.add(new BoxGeometry(0.17, 3.4, 0.12), { color: 0x3c2414, top: 0x54331e, at: [x, 1.7, back + 0.05] });
	p.add(new BoxGeometry(9, 0.2, 0.16), { color: 0x3c2414, top: 0x54331e, at: [0, 2.42, back + 0.07] });
	for (const x of [-2.6, -0.9, 0.8, 2.5]) p.add(new BoxGeometry(0.2, 0.22, 4), { color: 0x2a180e, top: 0x3c2414, at: [x, 2.66, back + 2] });
	// The chimney breast: two piers, a lintel, the breast above, the hearthstone before it.
	const stone = (x: number, y: number, w: number, h: number, z = 0.2, d = 0.5) => {
		p.add(new BoxGeometry(w, h, d), { color: 0x6e5c50, top: 0x9a8270, tint: 0.2, at: [FIRE.x + x, y, back + z] });
	};
	for (const side of [-1, 1]) for (let i = 0; i < 4; i++) stone(side * (0.72 + (i % 2) * 0.025), 0.14 + i * 0.27, 0.32, 0.25);
	for (let i = 0; i < 5; i++) stone(-0.72 + i * 0.36, 1.23, 0.345, 0.24);
	for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - (row > 1 ? 1 : 0); i++) stone((i - (3 - (row > 1 ? 1 : 0)) / 2) * 0.38, 1.66 + row * 0.27, 0.365, 0.25, 0.12, 0.34);
	p.add(new BoxGeometry(2.05, 0.1, 0.66), { color: 0x4e2f1c, top: 0x7a4a2a, at: [FIRE.x, 1.41, back + 0.26] });
	p.add(new BoxGeometry(1.9, 0.07, 0.7), { color: 0x5e5048, top: 0x8a7668, tint: 0.16, at: [FIRE.x, 0.03, back + 0.72] });
	// Inside it, soot, then the logs.
	p.add(new BoxGeometry(1.16, 1.15, 0.05), { color: 0x3a1a10, top: 0x140c0c, at: [FIRE.x, 0.58, back + 0.03] });
	for (const [x, y, r] of [[-0.16, 0.13, 0.35], [0.17, 0.13, -0.3], [0, 0.24, 0.12]] as const) p.add(new CylinderGeometry(0.065, 0.075, 0.62, 7), { color: 0x2a140c, top: 0x7a3a1a, tint: 0.25, at: [FIRE.x + x, y, FIRE.z + 0.02], rot: [0, r, Math.PI / 2] });
	// On the mantel: a jug, a candle stub, the founder's cup.
	p.add(new CylinderGeometry(0.06, 0.085, 0.19, 8), { color: 0x8a4a2a, top: 0xc0683a, at: [FIRE.x - 0.72, 1.555, back + 0.3] });
	p.add(new CylinderGeometry(0.03, 0.034, 0.12, 6), { color: 0xd8c8a0, top: 0xf0e4c8, at: [FIRE.x + 0.62, 1.52, back + 0.32] });
	p.add(new CylinderGeometry(0.055, 0.03, 0.1, 8), { color: 0xa87a28, top: 0xe0b040, at: [FIRE.x + 0.4, 1.51, back + 0.3] });
	// The sword, hung up above it.
	const sy = 1.86;
	p.add(new BoxGeometry(0.86, 0.05, 0.014), { color: 0xb8c0c8, top: 0xe8eef4, at: [FIRE.x + 0.08, sy, back + 0.33], rot: [0, 0, 0.06] });
	p.add(new BoxGeometry(0.035, 0.2, 0.04), { color: 0xa87a28, top: 0xe0b040, at: [FIRE.x - 0.36, sy - 0.026, back + 0.33], rot: [0, 0, 0.06] });
	p.add(new BoxGeometry(0.16, 0.036, 0.034), { color: 0x4a2c1a, at: [FIRE.x - 0.46, sy - 0.032, back + 0.33], rot: [0, 0, 0.06] });
	// The family's hanging on the right-hand wall.
	p.add(new PlaneGeometry(0.72, 1.12), { color: 0x7c1f1f, top: PALETTE.family, at: [2.08, 1.62, back + 0.04] });
	for (const y of [1.12, 2.13]) p.add(new BoxGeometry(0.74, 0.05, 0.02), { color: PALETTE.familyGold, at: [2.08, y, back + 0.05] });
	p.add(new CylinderGeometry(0.17, 0.17, 0.02, 4), { color: PALETTE.familyGold, at: [2.08, 1.64, back + 0.055], rot: [Math.PI / 2, 0, 0] });
	// A window on the left, the night in it.
	p.add(new BoxGeometry(0.86, 1.02, 0.08), { color: 0x3c2414, top: 0x54331e, at: [-2.32, 1.6, back + 0.04] });
	// The chair, turned a little to the room.
	const chair = (x: number, y: number, z: number, w: number, h: number, d: number, top = 0x7a4a2a) => {
		const c = Math.cos(CHAIR.turn);
		const s = Math.sin(CHAIR.turn);
		p.add(new BoxGeometry(w, h, d), { color: 0x4e2f1c, top, at: [CHAIR.x + x * c + z * s, y, CHAIR.z - x * s + z * c], rot: [0, CHAIR.turn, 0] });
	};
	chair(0, SEAT_H - 0.06, -0.02, 0.56, 0.07, 0.52);
	chair(0, SEAT_H - 0.015, -0.02, 0.48, 0.05, 0.44, PALETTE.family);
	for (const x of [-0.25, 0.25]) {
		chair(x, 0.19, 0.2, 0.06, 0.38, 0.06);
		chair(x, 0.62, -0.27, 0.07, 1.24, 0.07);
		chair(x, 0.68, -0.03, 0.06, 0.05, 0.5);
		chair(x, 0.54, 0.2, 0.05, 0.26, 0.05);
	}
	for (const y of [0.72, 0.94, 1.16]) chair(0, y, -0.27, 0.5, 0.13, 0.035);
	// What it was made with: shavings, a knife, offcuts by the chair.
	for (let i = 0; i < 9; i++) p.add(new TorusGeometry(0.03 + (i % 3) * 0.008, 0.006, 3, 7, 4), { color: 0xc89a5a, top: 0xf0d090, at: [CHAIR.x + 0.62 + Math.sin(i * 2.4) * 0.26, 0.02, CHAIR.z + 0.52 + Math.cos(i * 1.7) * 0.2], rot: [1.4, i, 0] });
	p.add(new BoxGeometry(0.34, 0.035, 0.08), { color: 0x7a4a2a, top: 0x9a6238, at: [CHAIR.x + 0.32, 0.03, CHAIR.z + 0.82], rot: [0, 0.5, 0] });
	// The rug, and a basket of logs.
	p.add(new CylinderGeometry(0.95, 0.95, 0.012, 18), { color: 0x7c2a22, top: 0x8a3428, at: [-0.3, 0.012, 0], scale: [1.25, 1, 0.62] });
	p.add(new CylinderGeometry(0.72, 0.72, 0.014, 18), { color: 0xa87838, top: 0xb88a48, at: [-0.3, 0.016, 0], scale: [1.25, 1, 0.58] });
	p.add(new CylinderGeometry(0.24, 0.19, 0.28, 9), { color: 0x6a4a28, top: 0xa87a44, tint: 0.2, at: [FIRE.x + 1.22, 0.14, back + 0.5] });
	for (let i = 0; i < 4; i++) p.add(new CylinderGeometry(0.05, 0.055, 0.42, 6), { color: 0x3c2414, top: 0x8a5a34, at: [FIRE.x + 1.12 + (i % 2) * 0.17, 0.32 + Math.floor(i / 2) * 0.09, back + 0.48], rot: [0.2, i * 0.5, Math.PI / 2 - 0.25] });
	return p.build('hearth:room');
}

/** The night outside: moonlit sky over a dark hill, unlit, so it stays cool beside the fire. */
function window(x: number, y: number, z: number): Mesh {
	const p = new Parts(5);
	p.add(new PlaneGeometry(0.7, 0.86), { color: 0x885566, top: 0x221a33, tint: 0, at: [x, y, z] });
	p.add(new CylinderGeometry(0.075, 0.075, 0.004, 12), { color: 0xffeebb, tint: 0, at: [x + 0.17, y + 0.22, z + 0.004], rot: [Math.PI / 2, 0, 0] });
	for (const [dx, w, h] of [[0, 0.7, 0.13], [-0.2, 0.3, 0.2], [0.05, 0.24, 0.17]] as const) p.add(new PlaneGeometry(w, h), { color: 0x0d0a08, top: 0x332844, tint: 0, at: [x + dx, y - 0.43 + h / 2, z + 0.006] });
	for (const [w, h] of [[0.05, 0.86], [0.7, 0.05]] as const) p.add(new BoxGeometry(w, h, 0.03), { color: 0x33221a, tint: 0, at: [x, y, z + 0.02] });
	return p.build('hearth:window', new MeshBasicMaterial({ vertexColors: true }));
}

/** Three nested tongues of flame that lean and stretch. */
function flames(): { group: Group; flicker(t: number): void; dispose(): void } {
	const group = new Group();
	group.position.set(FIRE.x, 0.17, FIRE.z + 0.06);
	const tongues: { mesh: Mesh; seed: number; h: number }[] = [];
	const add = (color: number, x: number, z: number, r: number, h: number, seed: number) => {
		const geo = lumpy(new ConeGeometry(r, h, 7, 3), 0.18, seed);
		geo.translate(0, h / 2, 0);
		const mesh = new Mesh(geo, new MeshBasicMaterial({ color }));
		mesh.position.set(x, 0, z);
		tongues.push({ mesh, seed, h });
		group.add(mesh);
	};
	add(0xd8481a, -0.17, 0, 0.17, 0.5, 1);
	add(0xd8481a, 0.18, 0, 0.16, 0.42, 2);
	add(0xe8621e, 0, -0.02, 0.22, 0.68, 3);
	add(0xffb84a, -0.06, 0.05, 0.14, 0.46, 4);
	add(0xffb84a, 0.12, 0.05, 0.11, 0.33, 5);
	add(0xfff0b0, 0.01, 0.1, 0.1, 0.32, 6);
	const bed = new Mesh(lumpy(new IcosahedronGeometry(0.3, 1), 0.12, 7), new MeshBasicMaterial({ color: 0xc8380e }));
	bed.scale.set(1.25, 0.16, 0.5);
	group.add(bed);
	return {
		group,
		flicker(t) {
			for (const { mesh, seed } of tongues) {
				mesh.scale.set(1 + 0.08 * Math.sin(t * 7 + seed * 3), 1 + 0.16 * Math.sin(t * 9.1 + seed * 2.1) + 0.1 * Math.sin(t * 15.7 + seed), 1);
				mesh.rotation.z = 0.1 * Math.sin(t * 4.3 + seed * 1.7);
			}
		},
		dispose() {
			group.traverse((o) => {
				if (!(o instanceof Mesh)) return;
				o.geometry.dispose();
				(o.material as MeshBasicMaterial).dispose();
			});
		},
	};
}

/** Seconds the scene's own small motions are timed by: its share is 0 to 1, and it runs about this long. */
const RUNS_S = 11;

export function buildHearth({ giver, heir: young, tier, still }: HearthPeople): HearthStage {
	const scene = new Scene();
	scene.background = new Color(0x120c10);
	const walls = room();
	const fire = flames();
	const old = buildHeir(giver, { sword: false });
	const heir = buildHeir(young, { sword: false });
	const shield = buildShield(tier);
	// Plain cloth and skin here: the rim that finds the heir on a dark floor would draw round everyone by a fire.
	for (const person of [old, heir]) person.mesh.material = vertexColourMaterial(false, true);
	const night = window(-2.32, 1.6, -1.65);
	scene.add(walls, night, fire.group, old.group, heir.group, shield);

	// The fire does nearly all of it; the window gives the dark side of things a little blue.
	const glow = new PointLight(0xffa35a, GLOW, 0, 1.35);
	glow.position.set(FIRE.x, 0.62, FIRE.z + 0.8);
	// Its light come back off the room, so the faces turned to us are not in the dark.
	const fill = new PointLight(0xffc890, 7.5, 0, 1.3);
	fill.position.set(0.1, 1.55, 2.7);
	const moon = new DirectionalLight(0x7a8cd8, 0.9);
	moon.position.set(-4, 3, 1.5);
	scene.add(glow, fill, moon, new HemisphereLight(0x6a5c88, 0x7a4a30, 0.9));

	const camera = new PerspectiveCamera(30, 16 / 9, 0.1, 40);
	const target = new Vector3();
	const inLap = new Vector3();
	const between = new Vector3();
	const reach = new Vector3();
	const onArm = new Vector3();
	const lapTurn = new Quaternion();
	const giveTurn = new Quaternion();
	const armTurn = new Quaternion();
	// Where the shield ends up on the young one's arm, found from a copy strapped to it.
	const strapped = strapToArm(new Mesh());
	heir.rig.bones['LowerArm.L'].add(strapped);

	const sit = (t: number, give: number, rest: number) => {
		const seconds = t * RUNS_S;
		old.pose('idle', 0);
		old.group.position.set(CHAIR.x, 0, CHAIR.z);
		old.group.rotation.y = CHAIR.turn;
		old.rig.bones.Hips.position.copy(old.rig.rest.Hips.position).setY(SEAT_H + 0.1);
		const breath = 0.015 * Math.sin(seconds * 1.6);
		// Working at it, until the young one comes.
		const work = (1 - over(t, 0.26, 0.36)) * Math.sin(seconds * 5.2);
		for (const side of ['L', 'R'] as const) {
			const out = side === 'L' ? 1 : -1;
			turn(old, `UpperLeg.${side}`, -1.42, out * 0.12, 0);
			turn(old, `LowerLeg.${side}`, 1.4, 0, 0);
			turn(old, `Foot.${side}`, 0.02);
			turn(old, `UpperArm.${side}`, -0.62 - 0.62 * give + 0.2 * rest, 0, out * (0.12 - 0.05 * give));
			turn(old, `LowerArm.${side}`, -1.02 + 0.72 * give - (side === 'R' ? 0.16 * work : 0), out * -0.42, 0);
		}
		turn(old, 'Spine', 0.06 + breath + 0.13 * give - 0.08 * rest);
		turn(old, 'Chest', 0.02 + breath);
		// Eyes on the work, then up to the young one's face.
		const up = over(t, 0.3, 0.44);
		turn(old, 'Head', 0.32 - 0.62 * up, 0.18 * up, 0);
		turn(old, 'Cape', 0.1);
	};

	const stand = (t: number, take: number, wear: number) => {
		const seconds = t * RUNS_S;
		const walked = over(t, 0.2, 0.46);
		const walking = walked > 0.001 && walked < 0.985;
		heir.pose(walking ? 'walk' : 'idle', walking ? (seconds * 0.8) % heir.clips.walk.duration : 0);
		heir.group.position.set(HEIR_FROM.x + (HEIR_AT.x - HEIR_FROM.x) * walked, 0, HEIR_FROM.z + (HEIR_AT.z - HEIR_FROM.z) * walked);
		// In from the right, then square to the chair, then half to us with the shield on.
		heir.group.rotation.y = -1.5 + 0.12 * over(t, 0.4, 0.5) + 0.95 * wear;
		if (walking) return;
		const breath = 0.015 * Math.sin(seconds * 1.9);
		turn(heir, 'Spine', 0.05 + breath + 0.16 * take * (1 - wear));
		turn(heir, 'Head', 0.24 * (1 - wear) + 0.18 * wear, 0.42 * wear, 0);
		turn(heir, 'UpperArm.R', -0.78 * take * (1 - wear), 0, -0.06);
		turn(heir, 'LowerArm.R', -0.5 * take * (1 - wear) - 0.12, 0.2 * take, 0);
		turn(heir, 'UpperArm.L', -0.78 * take + 0.82 * wear, 0, 0.06 + 0.14 * wear);
		turn(heir, 'LowerArm.L', -0.5 * take - 0.42 * wear - 0.12, -0.2 * take, 0);
	};

	return {
		scene,
		camera,
		pose(share, aspect) {
			const t = still ? STILL_AT : clamp(share);
			const give = over(t, 0.46, 0.58);
			const wear = over(t, 0.68, 0.8);
			sit(t, give * (1 - over(t, 0.7, 0.82)), over(t, 0.72, 0.86));
			stand(t, over(t, 0.5, 0.6), wear);
			old.group.updateMatrixWorld(true);
			heir.group.updateMatrixWorld(true);

			// On the old heir's knees, then held out between them, then on the young one's arm.
			old.group.localToWorld(inLap.set(0, SEAT_H + 0.27, 0.36));
			lapTurn.setFromEuler(E.set(-1.0, CHAIR.turn, 0, 'YXZ'));
			// Held between the four hands, wherever this pair's arms put them.
			between.set(0, 0.02, 0.05);
			for (const person of [old, heir]) for (const hand of ['Hand.L', 'Hand.R'] as const) between.addScaledVector(person.rig.bones[hand].getWorldPosition(reach), 0.25);
			giveTurn.setFromEuler(E.set(-0.22, 0.24, 0, 'YXZ'));
			strapped.getWorldPosition(onArm);
			strapped.getWorldQuaternion(armTurn);
			shield.position.copy(inLap).lerp(between, give).lerp(onArm, wear);
			shield.quaternion.copy(lapTurn).slerp(giveTurn, give).slerp(armTurn, wear);

			const seconds = still ? 0.6 : share * RUNS_S;
			fire.flicker(seconds);
			glow.intensity = still ? GLOW : GLOW * (1 + 0.09 * Math.sin(seconds * 8.3) + 0.06 * Math.sin(seconds * 13.1));

			// A slow push in. A narrow screen stands further back, so both stay in the frame.
			const push = still ? 0.6 : over(share, 0, 1);
			const back = Math.max(1, 1.55 / aspect);
			camera.position.set(0.3 - 0.3 * push, 1.32 - 0.08 * push, (4.75 - 0.75 * push) * back);
			camera.lookAt(target.set(-0.28, 0.98 - 0.04 * push, -0.3));
			if (camera.aspect !== aspect) {
				camera.aspect = aspect;
				camera.updateProjectionMatrix();
			}
		},
		dispose() {
			old.dispose();
			heir.dispose();
			walls.geometry.dispose();
			night.geometry.dispose();
			(night.material as MeshBasicMaterial).dispose();
			shield.geometry.dispose();
			strapped.geometry.dispose();
			fire.dispose();
			for (const light of [glow, fill, moon]) light.dispose();
		},
	};
}


/** Who tells the family's story by the fire, and the family it is about, oldest first (#803). */
export interface TellingPeople {
	teller: HeirLook;
	family: readonly HeirLook[];
	/** When each of `family` comes into the light, seconds in. */
	comes: readonly number[];
	/** How long the scene is, for the camera's slow push in. */
	seconds: number;
	/** Nobody walks and nothing flickers: they are simply there, each in turn. Reduced motion. */
	still: boolean;
}

export interface TellingStage {
	scene: Scene;
	camera: PerspectiveCamera;
	pose(seconds: number, aspect: number): void;
	dispose(): void;
}

/** Where the family stands, in the order they come: either side of the fire, then further from it. Eight at most: in a longer family the oldest make room again. */
const PLACES = [
	[0.72, -0.72], [-1.72, -0.95], [1.2, -0.4], [-2.2, -0.5], [1.68, -0.78], [-2.72, -0.95], [2.14, -0.36], [2.62, -0.82],
] as const;
/** Seconds from out of the picture to a place, and how much of it comes before the heir's line. */
const WALK_S = 1.6;
const EARLY_S = 0.8;

/** The same room as `buildHearth`: the heir who tells it in the chair, and one after another the family comes into the light. */
export function buildTelling({ teller, family, comes, seconds, still }: TellingPeople): TellingStage {
	const scene = new Scene();
	scene.background = new Color(0x120c10);
	const walls = room();
	const night = window(-2.32, 1.6, -1.65);
	const fire = flames();
	const told = buildHeir(teller, { sword: false });
	const kin = family.map((look) => buildHeir(look, { sword: false }));
	for (const person of [told, ...kin]) person.mesh.material = vertexColourMaterial(false, true);
	scene.add(walls, night, fire.group, told.group, ...kin.map((k) => k.group));
	const glow = new PointLight(0xffa35a, GLOW, 0, 1.35);
	glow.position.set(FIRE.x, 0.62, FIRE.z + 0.8);
	const fill = new PointLight(0xffc890, 9, 0, 1.3);
	fill.position.set(0.2, 1.7, 2.7);
	const moon = new DirectionalLight(0x7a8cd8, 0.9);
	moon.position.set(-4, 3, 1.5);
	scene.add(glow, fill, moon, new HemisphereLight(0x6a5c88, 0x7a4a30, 0.9));
	const camera = new PerspectiveCamera(30, 16 / 9, 0.1, 40);

	/** How wide a picture has to be for everyone to be in it whole: a larger family stands further out. */
	const wide = family.length > 4 ? 2.1 : 1.55;

	const sit = (s: number) => {
		told.pose('idle', 0);
		told.group.position.set(CHAIR.x, 0, CHAIR.z);
		told.group.rotation.y = CHAIR.turn - 0.3;
		told.rig.bones.Hips.position.copy(told.rig.rest.Hips.position).setY(SEAT_H + 0.1);
		for (const side of ['L', 'R'] as const) {
			const out = side === 'L' ? 1 : -1;
			turn(told, `UpperLeg.${side}`, -1.42, out * 0.12, 0);
			turn(told, `LowerLeg.${side}`, 1.4, 0, 0);
			turn(told, `Foot.${side}`, 0.02);
			// Telling it with both hands.
			turn(told, `UpperArm.${side}`, -0.55 - 0.16 * Math.sin(s * 1.3 + out), 0, out * 0.2);
			turn(told, `LowerArm.${side}`, -1.05 + 0.2 * Math.sin(s * 1.7 + out), out * -0.3, 0);
		}
		turn(told, 'Spine', 0.05 + 0.015 * Math.sin(s * 1.6));
		turn(told, 'Head', -0.12, 0.25 * Math.sin(s * 0.7), 0);
		turn(told, 'Cape', 0.1);
	};

	return {
		scene,
		camera,
		pose(at, aspect) {
			const s = still ? 0.6 : at;
			sit(s);
			kin.forEach((k, i) => {
				const [x, z] = PLACES[i % PLACES.length]!;
				const leaves = comes[i + PLACES.length];
				const come = still ? Number(at >= comes[i]!) : over(at, comes[i]! - EARLY_S, comes[i]! - EARLY_S + WALK_S);
				const go = leaves === undefined ? 0 : still ? Number(at >= leaves) : over(at, leaves - EARLY_S - WALK_S, leaves - EARLY_S);
				const here = come * (1 - go);
				k.group.visible = here > 0;
				if (!k.group.visible) return;
				const side = Math.sign(x);
				const walking = here < 0.985;
				if (walking) k.pose('walk', (at * 0.95) % k.clips.walk.duration);
				else k.pose('idle', (s * 0.5 + i * 0.37) % k.clips.idle.duration);
				k.group.position.set(side * 4.2 + (x - side * 4.2) * here, 0, z);
				// In towards the fire, then half to us and half to the one who tells it.
				k.group.rotation.y = walking ? side * (go > 0 ? 1.5 : -1.5) : -side * 0.5;
			});
			fire.flicker(s);
			glow.intensity = still ? GLOW : GLOW * (1 + 0.09 * Math.sin(s * 8.3) + 0.06 * Math.sin(s * 13.1));
			const push = still ? 1 : over(at, 0, seconds);
			camera.position.set(0.1, 1.36, (5.1 - 0.35 * push) * Math.max(1, wide / aspect));
			camera.lookAt(0.02, 0.84, -0.6);
			camera.aspect = aspect;
			camera.updateProjectionMatrix();
		},
		dispose() {
			for (const person of [told, ...kin]) person.dispose();
			walls.geometry.dispose();
			night.geometry.dispose();
			(night.material as MeshBasicMaterial).dispose();
			fire.dispose();
			for (const light of [glow, fill, moon]) light.dispose();
		},
	};
}

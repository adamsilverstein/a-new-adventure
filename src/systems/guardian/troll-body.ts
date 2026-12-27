import {
	BackSide,
	BoxGeometry,
	CapsuleGeometry,
	ConeGeometry,
	CylinderGeometry,
	DodecahedronGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	type BufferGeometry,
	type Material,
	type Object3D,
	type Vector3,
} from 'three';
import type { Side } from './fall';
import type { TrollState } from './troll';

/** The cool outline every enemy wears while it fights. */
export const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });

/** What the view tells a body each frame. */
export interface TrollFrame {
	realDt: number;
	clock: number;
	state: TrollState;
	/** 0..1 through a wind-up, or null. */
	tell: number | null;
	/** Ground speed, metres per second. */
	speed: number;
	/** 0..1: the left hand held out with the gift. */
	reach: number;
	/** Seconds since it was slain. */
	fallen?: number;
	/** Which way its head rolls then. */
	side?: Side;
}

/**
 * Old Tollan's body under the view's rings: the river kit's troll, or the
 * primitive stand-in while the kit's chunk is still loading (or failed to).
 */
export interface TrollBody {
	root: Group;
	pose(f: TrollFrame): void;
	/** The red tell pulse and the white hit flash; intensity 0 clears it. */
	tint(hex: number, intensity: number): void;
	outline(visible: boolean): void;
	/** The open left hand, in world space: where the gift is held out. */
	hand(out: Vector3): Vector3;
	/** A boulder to throw, the size of the one it lifts. */
	boulder(): Object3D;
	dispose(): void;
}

export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Builds the kit's troll, once its chunk (and the code that poses it, troll-kit-body.ts) is in. */
let buildKit: (() => TrollBody) | null = null;
let loading: Promise<void> | null = null;

/**
 * Load the river kit's chunk. Never a static import, so it stays out of the
 * first load; world/ has usually fetched it by the time a heir reaches the bridge.
 */
export function loadTrollKit(): Promise<void> {
	loading ??= Promise.all([import('@art/kit/river/index'), import('./troll-kit-body')]).then(
		([kit, body]) => void (buildKit = () => body.kitBody(kit)),
		// Offline or a failed chunk: the stand-in stays, and the next troll tries again.
		() => void (loading = null),
	);
	return loading;
}

/** The kit's troll if its chunk is in, else the stand-in. `kitBody` says which. */
export function createTrollBody(): TrollBody & { kitBody: boolean } {
	return buildKit ? { ...buildKit(), kitBody: true } : { ...standInBody(), kitBody: false };
}

/**
 * The stand-in, built from primitives: what Old Tollan looked like before the
 * river kit, kept for the frames (or the offline run) before its chunk is in.
 * Same poses by state, so every tell still reads.
 */
function standInBody(): TrollBody {
	const root = new Group();
	root.name = 'guardian:troll:stand-in';
	const geometries: BufferGeometry[] = [];
	const materials: Material[] = [];
	const outlines: Object3D[] = [];
	const track = <T extends BufferGeometry>(g: T): T => (geometries.push(g), g);
	const mat = <T extends Material>(m: T): T => (materials.push(m), m);

	const hide = mat(new MeshStandardMaterial({ color: 0x6f7a52, roughness: 0.9, flatShading: true }));
	const belly = mat(new MeshStandardMaterial({ color: 0x8e9468, roughness: 0.9, flatShading: true }));
	const cloth = mat(new MeshStandardMaterial({ color: 0x5a4330, roughness: 0.95, flatShading: true }));
	const wood = mat(new MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85, flatShading: true }));
	const bone = mat(new MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.6, flatShading: true }));
	const stone = mat(new MeshStandardMaterial({ color: 0x8a8378, roughness: 0.95, flatShading: true }));

	function part(geometry: BufferGeometry, material: MeshStandardMaterial, parent: Object3D, outline = true): Mesh {
		const m = new Mesh(geometry, material);
		m.castShadow = true;
		parent.add(m);
		if (outline) {
			const o = new Mesh(geometry, OUTLINE);
			o.scale.setScalar(1.08);
			m.add(o);
			outlines.push(o);
		}
		return m;
	}

	// Short thick legs; hips at 1 m.
	const hips = new Group();
	hips.position.y = 1;
	root.add(hips);
	const legGeometry = track(new CylinderGeometry(0.28, 0.24, 1, 7));
	const footGeometry = track(new BoxGeometry(0.45, 0.2, 0.6));
	const legs: Group[] = [];
	for (const side of [1, -1]) {
		const hip = new Group();
		hip.position.set(0.42 * side, 0, 0);
		part(legGeometry, hide, hip).position.y = -0.5;
		part(footGeometry, hide, hip, false).position.set(0, -0.95, 0.1);
		hips.add(hip);
		legs.push(hip);
	}
	part(track(new BoxGeometry(1.2, 0.45, 0.8)), cloth, hips, false).position.y = 0.05;

	// A hunched torso leaning forward, with the head low between the shoulders.
	const torso = new Group();
	torso.position.y = 0.15;
	hips.add(torso);
	const chest = part(track(new CapsuleGeometry(0.75, 0.7, 4, 10)), hide, torso);
	chest.position.set(0, 0.95, 0.05);
	chest.scale.set(1.15, 1, 0.9);
	part(track(new CapsuleGeometry(0.55, 0.4, 4, 8)), belly, torso, false).position.set(0, 0.7, 0.32);

	const head = new Group();
	head.position.set(0, 1.85, 0.45);
	torso.add(head);
	part(track(new BoxGeometry(0.62, 0.55, 0.6)), hide, head);
	const nose = part(track(new ConeGeometry(0.13, 0.4, 5)), belly, head, false);
	nose.position.set(0, -0.02, 0.38);
	nose.rotation.x = Math.PI / 2;
	const tuskGeometry = track(new ConeGeometry(0.06, 0.26, 5));
	const earGeometry = track(new ConeGeometry(0.1, 0.35, 4));
	for (const side of [1, -1]) {
		const tusk = part(tuskGeometry, bone, head, false);
		tusk.position.set(0.18 * side, -0.22, 0.3);
		tusk.rotation.set(-0.3, 0, 0.25 * side);
		const ear = part(earGeometry, hide, head, false);
		ear.position.set(0.36 * side, 0.12, -0.05);
		ear.rotation.z = -1.2 * side;
	}

	// Long arms from shoulder pivots. The right holds the club, the left lifts the stone.
	const armGeometry = track(new CylinderGeometry(0.22, 0.18, 1.3, 7));
	const handGeometry = track(new DodecahedronGeometry(0.24));
	function arm(side: 1 | -1): Group {
		const shoulder = new Group();
		shoulder.position.set(0.95 * side, 1.4, 0.05);
		torso.add(shoulder);
		part(armGeometry, hide, shoulder).position.y = -0.65;
		part(handGeometry, hide, shoulder, false).position.y = -1.35;
		return shoulder;
	}
	const right = arm(-1);
	const left = arm(1);

	const club = new Group();
	club.position.set(0, -1.35, 0);
	right.add(club);
	const shaft = part(track(new CylinderGeometry(0.12, 0.3, 3, 7)), wood, club);
	shaft.rotation.x = Math.PI / 2;
	shaft.position.z = 1.4;
	const knotGeometry = track(new ConeGeometry(0.07, 0.18, 4));
	for (let i = 0; i < 4; i++) {
		const knot = part(knotGeometry, bone, club, false);
		const a = (i / 4) * Math.PI * 2;
		knot.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 2.6);
		knot.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
	}

	const stoneGeometry = track(new DodecahedronGeometry(0.42));
	const heldStone = part(stoneGeometry, stone, left);
	heldStone.position.y = -1.6;
	heldStone.visible = false;

	let armR = 0;
	let armRy = 0;
	let armL = 0;
	let lean = 0;
	let sit = 0;
	let fallen = 0;

	return {
		root,
		pose({ realDt, clock, state, reach }) {
			// Pose targets: right arm pitch (club), its swing, left arm pitch (stone), body lean, sitting.
			let tR = 0.2;
			let tRy = 0;
			let tL = 0.1;
			let tLean = 0.15;
			let tSit = 0;
			if (state === 'slam-tell') {
				tR = -2.9;
				tLean = -0.2;
			} else if (state === 'slam' || state === 'recover') {
				tR = 1.05;
				tLean = 0.55;
			} else if (state === 'stuck') {
				// Tugging at the club wedged in the boards.
				tR = 1.05 + Math.sin(clock * 9) * 0.06;
				tLean = 0.6 + Math.sin(clock * 9) * 0.06;
			} else if (state === 'lob-tell') {
				tL = -2.8;
				tLean = -0.15;
			} else if (state === 'lob-recover') {
				tL = 1.1;
				tLean = 0.35;
			} else if (state === 'sweep-tell') {
				tR = 1.4;
				tRy = 1.3;
			} else if (state === 'sweep') {
				tR = 1.4;
				tRy = -1.4;
			} else if (state === 'stagger') {
				tLean = -0.35;
			} else if (state === 'kneel' || state === 'fallen') {
				tSit = 1;
				tR = 0.6;
				tLean = 0.1;
			} else if (state === 'friendly') {
				// Club over the shoulder.
				tR = -2.2;
				tLean = 0.05;
			}
			// Held out in front, palm up, with the gift.
			tL += (1.3 - tL) * reach;
			const fast = state === 'slam' || state === 'sweep' ? 30 : 9;
			armR = ease(armR, tR, fast, realDt);
			armRy = ease(armRy, tRy, fast, realDt);
			armL = ease(armL, tL, 9, realDt);
			lean = ease(lean, tLean, 8, realDt);
			sit = ease(sit, tSit, 4, realDt);

			right.rotation.set(-armR, armRy, 0);
			left.rotation.set(-armL, 0, 0);
			torso.rotation.x = lean;
			hips.position.y = 1 - sit * 0.75;
			heldStone.visible = state === 'lob-tell';
			// Sitting: the club lies on the deck beside it.
			club.visible = state !== 'kneel' && state !== 'fallen';

			const stride = state === 'stalk' || state === 'retreat' || state === 'friendly' ? 0.35 : 0;
			legs.forEach((hip, i) => {
				const a = Math.sin(clock * 5 + (i ? Math.PI : 0)) * stride;
				hip.rotation.x = a * (1 - sit) - sit * 1.4;
			});
			if (state === 'fallen') {
				fallen += realDt;
				root.rotation.x = -Math.min(1, fallen / 0.8) * (Math.PI / 2) * 0.9;
			}
		},
		tint(hex, intensity) {
			hide.emissive.setHex(intensity > 0 ? hex : 0x000000);
			hide.emissiveIntensity = intensity;
		},
		outline(visible) {
			for (const o of outlines) o.visible = visible;
		},
		hand: (out) => left.localToWorld(out.set(0, -1.6, 0.2)),
		boulder: () => new Mesh(stoneGeometry, stone),
		dispose() {
			for (const m of materials) m.dispose();
			for (const g of geometries) g.dispose();
		},
	};
}

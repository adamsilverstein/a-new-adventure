import {
	BackSide,
	BoxGeometry,
	CapsuleGeometry,
	CircleGeometry,
	ConeGeometry,
	CylinderGeometry,
	DodecahedronGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	type BufferGeometry,
	type Material,
	type Object3D,
} from 'three';
import type { GuardianView } from './views';
import type { TrollBrain, TrollState } from './troll';

/**
 * Placeholder troll, built from primitives until the river kit's troll (#266)
 * lands. Same readability rules as the stag: a cool outline while it fights,
 * a red pulse before every attack, and every tell is also a pose (club raised
 * for a slam, a stone held up for a lob, the arm wound back for a sweep). A
 * slam or a lob also shows where it lands: a dark shadow ring on the deck and
 * a red ring closing on it. Sitting drops the club and the outline.
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const MERCY = new MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
const ringGeometry = new RingGeometry(0.9, 1, 48);
const discGeometry = new CircleGeometry(1, 32);

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;

export function createTrollView(brain: TrollBrain): GuardianView {
	const group = new Group();
	group.name = 'guardian:troll';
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

	const pose = new Group();
	group.add(pose);

	// Short thick legs; hips at 1 m.
	const hips = new Group();
	hips.position.y = 1;
	pose.add(hips);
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
	for (const side of [1, -1]) {
		const tusk = part(tuskGeometry, bone, head, false);
		tusk.position.set(0.18 * side, -0.22, 0.3);
		tusk.rotation.set(-0.3, 0, 0.25 * side);
		const ear = part(track(new ConeGeometry(0.1, 0.35, 4)), hide, head, false);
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
	const shaft = part(track(new CylinderGeometry(0.12, 0.26, 2.2, 7)), wood, club);
	shaft.rotation.x = Math.PI / 2;
	shaft.position.z = 1.0;
	for (let i = 0; i < 4; i++) {
		const knot = part(track(new ConeGeometry(0.07, 0.18, 4)), bone, club, false);
		const a = (i / 4) * Math.PI * 2;
		knot.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 1.8);
		knot.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
	}

	const heldStone = part(track(new DodecahedronGeometry(0.42)), stone, left);
	heldStone.position.y = -1.6;
	heldStone.visible = false;

	const shadow = new Mesh(discGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.set(1.3, 1.1, 1);
	group.add(shadow);

	// Its own tell ring round its feet, as every enemy has.
	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);

	const mercy = new Mesh(ringGeometry, MERCY);
	mercy.rotation.x = -Math.PI / 2;
	mercy.position.y = 0.025;
	mercy.visible = false;
	group.add(mercy);

	// Where a slam or a boulder lands, in deck space: a shadow disc and a closing red ring.
	const target = new Group();
	target.visible = false;
	group.add(target);
	const targetShadow = new Mesh(discGeometry, SHADOW);
	targetShadow.rotation.x = -Math.PI / 2;
	targetShadow.position.y = 0.02;
	target.add(targetShadow);
	const targetRing = new Mesh(ringGeometry, TELL);
	targetRing.rotation.x = -Math.PI / 2;
	targetRing.position.y = 0.035;
	target.add(targetRing);

	const flying = new Mesh(heldStone.geometry, stone);
	flying.castShadow = true;
	flying.visible = false;
	group.add(flying);

	let clock = 0;
	let flashLeft = 0;
	let fallen = -1;
	let armR = 0;
	let armRy = 0;
	let armL = 0;
	let lean = 0;
	let sit = 0;

	const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

	/** A deck point in this group's frame, which follows the troll's position and facing. */
	function local(wx: number, wz: number): { x: number; z: number } {
		const yaw = Math.atan2(brain.fx, brain.fz);
		const dx = wx - brain.x;
		const dz = wz - brain.z;
		const c = Math.cos(yaw);
		const s = Math.sin(yaw);
		return { x: dx * c - dz * s, z: dx * s + dz * c };
	}

	return {
		group,
		animate(realDt, anyState, tell) {
			const state = anyState as TrollState;
			clock += realDt;
			if (flashLeft > 0) flashLeft -= realDt;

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
				tR = 1.25;
				tLean = 0.45;
			} else if (state === 'stuck') {
				// Tugging at the club wedged in the boards.
				tR = 1.25 + Math.sin(clock * 9) * 0.08;
				tLean = 0.5 + Math.sin(clock * 9) * 0.06;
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

			ring.visible = tell !== null;
			if (tell !== null) ring.scale.setScalar(1.9 + (1 - tell) * 1.6);
			if (flashLeft > 0) {
				hide.emissive.setHex(FLASH_WHITE);
				hide.emissiveIntensity = 1;
			} else if (tell !== null) {
				hide.emissive.setHex(TELL_RED);
				hide.emissiveIntensity = 0.25 + 0.35 * Math.abs(Math.sin(tell * tell * 18));
			} else {
				hide.emissive.setHex(0x000000);
			}

			// The landing ring: through a slam or lob wind-up, and under a boulder in the air.
			const ringRadius = state === 'lob-tell' || brain.boulder ? brain.tuning.lob.hitRadius : brain.tuning.slam.hitRadius;
			const at = brain.boulder ?? (state === 'slam-tell' || state === 'lob-tell' ? { x: brain.ringX, z: brain.ringZ } : null);
			target.visible = at !== null;
			if (at) {
				const p = local(at.x, at.z);
				target.position.set(p.x, 0, p.z);
				targetShadow.scale.setScalar(ringRadius);
				const closing = brain.boulder ? 1 - brain.boulder.t / brain.boulder.flight : (tell ?? 0);
				targetRing.scale.setScalar(ringRadius * (1 + (1 - closing) * 1.2));
			}
			flying.visible = brain.boulder !== null;
			if (brain.boulder) {
				const k = 1 - brain.boulder.t / brain.boulder.flight;
				const from = local(brain.boulder.fromX, brain.boulder.fromZ);
				const to = local(brain.boulder.x, brain.boulder.z);
				flying.position.set(from.x + (to.x - from.x) * k, 3 + Math.sin(k * Math.PI) * 3 - k * 2.6, from.z + (to.z - from.z) * k);
				flying.rotation.set(k * 6, k * 4, 0);
			}

			const showOutline = state !== 'kneel' && state !== 'friendly' && state !== 'fallen';
			for (const o of outlines) o.visible = showOutline;
			mercy.visible = state === 'kneel';
			if (mercy.visible) mercy.scale.setScalar(2.4 + Math.sin(clock * 2) * 0.12);

			if (state === 'fallen') {
				if (fallen < 0) fallen = 0;
				fallen += realDt;
				pose.rotation.x = -Math.min(1, fallen / 0.8) * (Math.PI / 2) * 0.9;
				pose.position.y = Math.max(0, fallen - 2.5) * -0.4;
				shadow.visible = fallen < 2.5;
			}
		},
		flash() {
			flashLeft = 0.09;
		},
		gone() {
			return fallen > 4.5;
		},
		dispose() {
			for (const m of materials) m.dispose();
			for (const g of geometries) g.dispose();
		},
	};
}

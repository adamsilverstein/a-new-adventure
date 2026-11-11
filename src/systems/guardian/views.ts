import {
	BackSide,
	BoxGeometry,
	CapsuleGeometry,
	CircleGeometry,
	ConeGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	SphereGeometry,
	TorusGeometry,
	type BufferGeometry,
	type Material,
	type Object3D,
} from 'three';
import type { BrainState } from './brain';
import type { TrollState } from './troll';
import type { StagForm } from './tuning';

/**
 * Greybox guardian visuals, built from primitives until src/art has a kit
 * piece for it. Same readability rules as enemies/: a cool outline while it
 * fights, a red pulse and a closing ring before every attack, and every tell
 * also reads as a pose (head down and pawing for a charge, head wound back for
 * a sweep), so nothing depends on colour alone. Kneeling and friendly drop the
 * outline and warm the antlers, so "this one won't fight" reads at a glance.
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const STAR = new MeshBasicMaterial({ color: 0xffe28a });
const MERCY = new MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
const ringGeometry = new RingGeometry(0.92, 1, 48);
const shadowGeometry = new CircleGeometry(1, 24);
const starGeometry = new SphereGeometry(0.07, 8, 6);

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;
const ANTLER_COLD = 0x9fd8c0;
const ANTLER_WARM = 0xffd27a;

export interface GuardianView {
	group: Group;
	/** Per rendered frame: pose follows the brain's state; `tell` is 0..1 through a wind-up. */
	animate(realDt: number, state: BrainState | TrollState, tell: number | null, speed: number): void;
	flash(): void;
	/** After a slay: whether the fall and fade have finished. */
	gone(): boolean;
	dispose(): void;
}

export function createGuardianView(form: StagForm): GuardianView {
	const fawn = form === 'fawn';
	const s = fawn ? 0.85 : 1.35;
	const group = new Group();
	group.name = `guardian:${form}`;
	const geometries: BufferGeometry[] = [];
	const materials: Material[] = [];
	const outlines: Object3D[] = [];
	const track = <T extends BufferGeometry>(g: T): T => (geometries.push(g), g);
	const mat = <T extends Material>(m: T): T => (materials.push(m), m);

	const coat = mat(new MeshStandardMaterial({ color: fawn ? 0xb07a4a : 0x7a5638, roughness: 0.85, flatShading: true }));
	const belly = mat(new MeshStandardMaterial({ color: fawn ? 0xe8d2b0 : 0xc9ad88, roughness: 0.9, flatShading: true }));
	const hoof = mat(new MeshStandardMaterial({ color: 0x2e241c, roughness: 0.8 }));
	const antlerMat = mat(new MeshStandardMaterial({ color: 0xe8dcc0, emissive: ANTLER_COLD, emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }));

	function part(geometry: BufferGeometry, material: MeshStandardMaterial, parent: Object3D, outline = true): Mesh {
		const m = new Mesh(geometry, material);
		m.castShadow = true;
		parent.add(m);
		if (outline) {
			const o = new Mesh(geometry, OUTLINE);
			o.scale.setScalar(1.1);
			m.add(o);
			outlines.push(o);
		}
		return m;
	}

	const pose = new Group();
	group.add(pose);

	// Body along +z (facing), on four legs hung from hip pivots.
	const torso = new Group();
	torso.position.y = 1.15 * s;
	pose.add(torso);
	const body = part(track(new CapsuleGeometry(0.36 * s, 1.15 * s, 4, 10)), coat, torso);
	body.rotation.x = Math.PI / 2;
	const under = part(track(new CapsuleGeometry(0.3 * s, 0.8 * s, 4, 8)), belly, torso, false);
	under.rotation.x = Math.PI / 2;
	under.position.y = -0.16 * s;

	const legGeometry = track(new CylinderGeometry(0.09 * s, 0.065 * s, 1 * s, 6));
	const hoofGeometry = track(new BoxGeometry(0.14 * s, 0.1 * s, 0.18 * s));
	const legs: Group[] = [];
	for (const [x, z] of [
		[0.22, 0.5],
		[-0.22, 0.5],
		[0.22, -0.55],
		[-0.22, -0.55],
	] as const) {
		const hip = new Group();
		hip.position.set(x * s, -0.05 * s, z * s);
		const leg = part(legGeometry, coat, hip);
		leg.position.y = -0.5 * s;
		const h = part(hoofGeometry, hoof, hip, false);
		h.position.y = -1.02 * s;
		torso.add(hip);
		legs.push(hip);
	}

	// Neck and head, with the antlers on the head so a bow carries them down.
	const neck = new Group();
	neck.position.set(0, 0.2 * s, 0.7 * s);
	torso.add(neck);
	const neckMesh = part(track(new CylinderGeometry(0.17 * s, 0.24 * s, 0.75 * s, 7)), coat, neck);
	neckMesh.position.y = 0.33 * s;
	const head = new Group();
	head.position.y = 0.72 * s;
	neck.add(head);
	part(track(new BoxGeometry(0.3 * s, 0.3 * s, 0.42 * s)), coat, head).position.z = 0.08 * s;
	part(track(new BoxGeometry(0.2 * s, 0.18 * s, 0.3 * s)), belly, head).position.set(0, -0.06 * s, 0.38 * s);
	const earGeometry = track(new ConeGeometry(0.07 * s, 0.22 * s, 5));
	for (const side of [1, -1]) {
		const ear = part(earGeometry, coat, head, false);
		ear.position.set(0.19 * side * s, 0.12 * s, -0.05 * s);
		ear.rotation.z = -1.1 * side;
	}

	const antlers = new Group();
	antlers.position.set(0, 0.15 * s, 0);
	head.add(antlers);
	const beamGeometry = track(new CylinderGeometry(0.035, 0.05, 1, 5));
	function tine(parent: Object3D, length: number, rx: number, rz: number, y: number): Object3D {
		const pivot = new Group();
		pivot.position.y = y;
		pivot.rotation.set(rx, 0, rz);
		parent.add(pivot);
		const m = part(beamGeometry, antlerMat, pivot);
		m.scale.set(s, length, s);
		m.position.y = length / 2;
		return pivot;
	}
	for (const side of [1, -1]) {
		if (fawn) {
			// Nubs: the fawn's antlers have barely started.
			tine(antlers, 0.18, -0.2, -0.35 * side, 0);
			continue;
		}
		const beam = tine(antlers, 1.05, -0.35, -0.7 * side, 0);
		tine(beam, 0.4, 0.5, 0.4 * side, 0.35);
		tine(beam, 0.38, 0.4, -0.5 * side, 0.65);
		tine(beam, 0.32, -0.3, 0.45 * side, 0.95);
	}

	const tail = part(track(new ConeGeometry(0.09 * s, 0.22 * s, 5)), belly, torso, false);
	tail.position.set(0, 0.2 * s, -0.95 * s);
	tail.rotation.x = -2.3;

	if (fawn) {
		// White dapples along the back.
		const spot = track(new SphereGeometry(0.06, 6, 4));
		for (let i = 0; i < 8; i++) {
			const m = new Mesh(spot, belly);
			m.position.set((i % 2 ? 0.14 : -0.14) * s, 0.36 * s, (-0.5 + i * 0.14) * s);
			torso.add(m);
		}
	}

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.set(0.8 * s, 1.5 * s, 1);
	group.add(shadow);

	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);

	// Soft pale ring while it kneels: the mercy cue (walk away to spare).
	const mercy = new Mesh(ringGeometry, MERCY);
	mercy.rotation.x = -Math.PI / 2;
	mercy.position.y = 0.025;
	mercy.visible = false;
	group.add(mercy);

	// Dazed: stars circling the head.
	const stars = new Group();
	stars.position.set(0, 2.3 * s, 0.9 * s);
	stars.visible = false;
	for (let i = 0; i < 3; i++) {
		const m = new Mesh(starGeometry, STAR);
		const a = (i / 3) * Math.PI * 2;
		m.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
		stars.add(m);
	}
	group.add(stars);

	let clock = 0;
	let flashLeft = 0;
	let fallen = -1;
	// Smoothed pose values.
	let lower = 0;
	let neckPitch = 0;
	let neckYaw = 0;
	let lean = 0;
	let kneel = 0;
	let warm = 0;

	const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

	return {
		group,
		animate(realDt, state, tell, speed) {
			clock += realDt;
			if (flashLeft > 0) flashLeft -= realDt;

			// Targets for this state.
			let tPitch = 0;
			let tYaw = 0;
			let tLean = 0;
			let tKneel = 0;
			let tWarm = 0;
			if (state === 'charge-tell') {
				tPitch = 1.1;
				tLean = 0.12;
			} else if (state === 'charge') {
				tPitch = 1.2;
				tLean = 0.18;
			} else if (state === 'sweep-tell') {
				tPitch = 0.6;
				tYaw = 0.9;
			} else if (state === 'sweep') {
				tPitch = 0.6;
				tYaw = -1;
			} else if (state === 'dazed') {
				tPitch = 0.5 + Math.sin(clock * 6) * 0.2;
				tYaw = Math.sin(clock * 4) * 0.3;
			} else if (state === 'kneel') {
				tKneel = 1;
				// Head bowed low, antlers forward: it offers no fight.
				tPitch = 1.35;
				tWarm = 1;
			} else if (state === 'friendly') {
				tWarm = 1;
				tPitch = speed > 0.1 ? 0.15 : 0.35;
			} else if (state === 'fallen') {
				tKneel = 1;
			}
			neckPitch = ease(neckPitch, tPitch, state === 'sweep' ? 30 : 10, realDt);
			neckYaw = ease(neckYaw, tYaw, state === 'sweep' ? 30 : 10, realDt);
			lean = ease(lean, tLean, 10, realDt);
			kneel = ease(kneel, tKneel, 5, realDt);
			warm = ease(warm, tWarm, 3, realDt);

			neck.rotation.set(neckPitch, neckYaw, 0);
			torso.rotation.x = lean + kneel * 0.08;
			lower = kneel * 0.72 * s;
			torso.position.y = 1.15 * s - lower;

			// Legs: a walk cycle scaled by speed, a gallop in a charge, a paw in a charge tell, folded when kneeling.
			const gallop = state === 'charge';
			const stride = gallop ? 0.9 : Math.min(1, speed / 3) * 0.45;
			const rate = gallop ? 16 : 7;
			legs.forEach((hip, i) => {
				const phase = i === 0 || i === 3 ? 0 : Math.PI;
				let a = Math.sin(clock * rate + phase) * stride;
				if (state === 'charge-tell' && i === 0) a = -Math.abs(Math.sin(clock * 14)) * 0.9;
				// Folded under the body: forelegs tuck back, hind legs forward.
				const fold = i < 2 ? 1.5 : -1.35;
				hip.rotation.x = a * (1 - kneel) + fold * kneel;
			});

			// Telegraph: red pulse, a closing ring, all on top of the pose.
			ring.visible = tell !== null;
			if (tell !== null) ring.scale.setScalar(1.6 * s + (1 - tell) * 1.6);
			if (flashLeft > 0) {
				coat.emissive.setHex(FLASH_WHITE);
				coat.emissiveIntensity = 1;
			} else if (tell !== null) {
				coat.emissive.setHex(TELL_RED);
				coat.emissiveIntensity = 0.25 + 0.35 * Math.abs(Math.sin(tell * tell * 18));
			} else {
				coat.emissive.setHex(0x000000);
			}

			antlerMat.emissive.setHex(warm > 0.5 ? ANTLER_WARM : ANTLER_COLD);
			antlerMat.emissiveIntensity = 0.35 + warm * 0.6 + (state === 'kneel' ? Math.sin(clock * 2) * 0.15 : 0);
			const showOutline = warm < 0.5 && state !== 'fallen';
			for (const o of outlines) o.visible = showOutline;

			mercy.visible = state === 'kneel';
			if (mercy.visible) mercy.scale.setScalar(2.2 * s + Math.sin(clock * 2) * 0.12);

			stars.visible = state === 'dazed';
			stars.rotation.y = clock * 5;

			if (state === 'fallen') {
				if (fallen < 0) fallen = 0;
				fallen += realDt;
				pose.rotation.z = Math.min(1, fallen / 0.6) * (Math.PI / 2) * 0.92;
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

export interface SealView {
	group: Group;
	/**
	 * `breakMs`: ms since the seal-break cinematic started (see cinematic.ts
	 * BEATS), or null while the seal is whole. A seal broken before this room
	 * was entered shows its final, spent look.
	 */
	animate(realDt: number, ready: boolean, breakMs: number | null, way?: { run: number; glow: number }): void;
	dispose(): void;
}

/** The gate the light runs to once the seal breaks, relative to the seal: its face, width and height. */
export interface SealGate {
	dx: number;
	dz: number;
	w: number;
	h: number;
}

/** world/'s stone is 1.2 x 2.6 x 0.7; its face towards the heir is at z +0.35. */
const STONE_FACE_Z = 0.37;
/** Crack segments on the stone's face: x, y (centre), length, angle. They grow out from the rune. */
const CRACKS: [number, number, number, number][] = [
	[0, 1.6, 0.5, 0],
	[0.12, 2.0, 0.55, -0.5],
	[-0.15, 1.15, 0.6, 0.45],
	[0.28, 1.25, 0.45, -0.9],
	[-0.25, 2.1, 0.5, 0.7],
	[0.05, 0.7, 0.55, -0.2],
	[-0.3, 1.7, 0.35, 1.4],
	[0.32, 1.85, 0.3, -1.3],
];

/** The rails of light start this far from the seal's centre, clear of its ring. */
const WAY_FROM = 1.2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * The seal's living part, laid over world/'s stone: a ring of light round it
 * that brightens once its guardian is resolved. When it breaks, cracks of
 * light run up its face, then the light bursts out: a column into the sky and
 * a wave across the ground.
 */
export function createSealView(gate?: SealGate): SealView {
	const group = new Group();
	group.name = 'guardian:seal';
	const glow = new MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0x7fc8ff, emissiveIntensity: 0.6, roughness: 0.4, transparent: true, opacity: 0.9 });
	const column = new MeshBasicMaterial({ color: 0xfff3d0, transparent: true, opacity: 0, depthWrite: false });
	const waveMat = new MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
	const crackMat = new MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0 });
	const torus = new TorusGeometry(1, 0.05, 6, 40);
	const ring = new Mesh(torus, glow);
	ring.rotation.x = Math.PI / 2;
	ring.position.y = 0.9;
	const shaftGeometry = new CylinderGeometry(0.6, 0.9, 12, 16, 1, true);
	const shaft = new Mesh(shaftGeometry, column);
	shaft.position.y = 6;
	shaft.visible = false;
	const waveGeometry = new RingGeometry(0.85, 1, 48);
	const wave = new Mesh(waveGeometry, waveMat);
	wave.rotation.x = -Math.PI / 2;
	wave.position.y = 0.04;
	wave.visible = false;
	const crackGeometry = new BoxGeometry(0.035, 1, 0.02);
	const cracks = new Group();
	cracks.position.z = STONE_FACE_Z;
	for (const [x, y, length, angle] of CRACKS) {
		const m = new Mesh(crackGeometry, crackMat);
		m.position.set(x, y, 0);
		m.rotation.z = angle;
		m.userData.length = length;
		m.scale.y = 0.001;
		cracks.add(m);
	}
	group.add(ring, shaft, wave, cracks);

	// The way on (#215): two rails of light from the seal to the gate, and the gate's bars lit.
	const wayMat = new MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false });
	const wayGeometry = new BoxGeometry(1, 1, 1);
	const way = new Group();
	way.name = 'guardian:seal-way';
	way.visible = false;
	const rails: Mesh[] = [];
	if (gate) {
		const length = Math.hypot(gate.dx, gate.dz);
		way.rotation.y = Math.atan2(gate.dx, gate.dz);
		// Either side of the stone, so the kneel shot sees them past it.
		for (const side of [-1, 1]) {
			const rail = new Mesh(wayGeometry, wayMat);
			rail.position.set(side * Math.min(1.1, gate.w / 2 - 0.3), 0.05, WAY_FROM);
			rail.userData.length = length - WAY_FROM;
			rails.push(rail);
			way.add(rail);
		}
		const bars = Math.max(3, Math.round(gate.w / 0.6));
		for (let i = 0; i < bars; i++) {
			const bar = new Mesh(wayGeometry, wayMat);
			bar.name = 'guardian:seal-way:bar';
			bar.scale.set(0.08, gate.h - 0.3, 0.05);
			bar.position.set(-gate.w / 2 + ((i + 0.5) * gate.w) / bars, (gate.h - 0.3) / 2, length - 0.04);
			way.add(bar);
		}
		for (const y of [0.9, gate.h - 0.5]) {
			const cross = new Mesh(wayGeometry, wayMat);
			cross.name = 'guardian:seal-way:bar';
			cross.scale.set(gate.w, 0.08, 0.05);
			cross.position.set(0, y, length - 0.04);
			way.add(cross);
		}
		group.add(way);
	}

	let clock = 0;
	return {
		group,
		animate(realDt, ready, breakMs, lit) {
			clock += realDt;
			way.visible = !!lit && lit.glow > 0.01;
			if (way.visible && lit) {
				// A slow pulse, well under the flash limit.
				wayMat.opacity = lit.glow * (0.6 + Math.sin(clock * 2.4) * 0.15);
				for (const rail of rails) {
					const len = Math.max(0.001, (rail.userData.length as number) * lit.run);
					rail.scale.set(0.12, 0.03, len);
					rail.position.z = WAY_FROM + len / 2;
				}
				for (const m of way.children) if (m.name === 'guardian:seal-way:bar') m.visible = lit.run >= 1;
			}
			if (breakMs === null) {
				ring.visible = true;
				ring.scale.setScalar(1);
				glow.opacity = 0.9;
				ring.position.y = 0.9 + Math.sin(clock * 1.5) * 0.08;
				ring.rotation.z = clock * 0.4;
				glow.emissiveIntensity = ready ? 1.2 + Math.sin(clock * 4) * 0.4 : 0.35;
				return;
			}
			// Crack: the ring trembles and tightens, cracks run up the face.
			const crack = clamp01((breakMs - 700) / 800);
			cracks.children.forEach((m, i) => {
				const grow = clamp01(crack * 1.6 - i * 0.08);
				m.scale.y = Math.max(0.001, grow * (m.userData.length as number));
			});
			crackMat.opacity = breakMs > 4000 ? 0.55 : crack;

			// Light: at 1.5 s the ring bursts outward, a column rises and a wave runs across the ground.
			const light = (breakMs - 1500) / 1000;
			if (light < 0) {
				ring.visible = true;
				ring.position.y = 0.9 + Math.sin(clock * 40) * 0.03 * crack;
				ring.scale.setScalar(1 - 0.25 * crack);
				glow.emissiveIntensity = 1.4 + crack * 1.5;
			} else {
				ring.visible = light < 0.6;
				ring.scale.setScalar(0.75 + light * 4);
				glow.opacity = Math.max(0, 0.9 - light * 1.5);
			}
			shaft.visible = light >= 0 && light < 3;
			column.opacity = light < 0 ? 0 : light < 0.3 ? (light / 0.3) * 0.75 : Math.max(0, 0.75 * (1 - (light - 0.3) / 2.7));
			wave.visible = light >= 0 && light < 1.4;
			wave.scale.setScalar(0.6 + Math.max(0, light) * 6);
			waveMat.opacity = Math.max(0, 0.7 * (1 - light / 1.4));
		},
		dispose() {
			glow.dispose();
			column.dispose();
			waveMat.dispose();
			crackMat.dispose();
			wayMat.dispose();
			wayGeometry.dispose();
			torus.dispose();
			shaftGeometry.dispose();
			waveGeometry.dispose();
			crackGeometry.dispose();
		},
	};
}

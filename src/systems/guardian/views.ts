import { withAir } from '@art/look/atmosphere';
import {
	AdditiveBlending,
	BackSide,
	BoxGeometry,
	CircleGeometry,
	Color,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	ShaderMaterial,
	TorusGeometry,
	type Object3D,
} from 'three';
import { DEER, type DeerModel, fawnModel, type Limb, stagModel } from '@art/creatures/index';
import { dizzyStarGeometry } from '@art/loot';
import { materials } from '@art/materials';
import { WARNING_ORDER } from '@art/strokes';
import type { BrainState } from './brain';
import type { EntrancePose } from './entrance';
import { createMercy } from './mercy';
import type { TrollState } from './troll';
import { placeSweepRing } from './sweep-ring';
import { FORMS, type StagForm } from './tuning';

/**
 * The Old Stag and its fawn, on the models in src/art/creatures, posed on a rig
 * of pivots. Same readability rules as enemies/: a cool outline while it
 * fights, a red pulse and a closing ring before every attack, and every tell
 * also reads as a pose (head down and pawing for a charge, head wound back for
 * a sweep), so nothing depends on colour alone. Kneeling and friendly drop the
 * outline and warm the antlers, so "this one won't fight" reads at a glance;
 * kneeling also puts on the gold light every guardian shares (mercy.ts).
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false, fog: false });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const STAR = new MeshBasicMaterial({ color: 0xffe28a });
const ringGeometry = new RingGeometry(0.92, 1, 48);
const shadowGeometry = new CircleGeometry(1, 24);
const starGeometry = dizzyStarGeometry();

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;
const ANTLER_COLD = 0x9fd8c0;
const ANTLER_WARM = 0xffd27a;
/** The pool's light on its hide while it kneels, so a brown body lifts off brown earth. */
const MERCY_HIDE = 0xa89468;

export interface GuardianView {
	group: Group;
	/** Per rendered frame: pose follows the brain's state; `tell` is 0..1 through a wind-up. */
	animate(realDt: number, state: BrainState | TrollState, tell: number | null, speed: number): void;
	flash(): void;
	/** The pose of its entrance (entrance.ts), over whatever its state would hold, or null once it is over. */
	enter(pose: EntrancePose | null): void;
	dispose(): void;
}

/** Build on first use, then share: every view of a form draws the same geometry, so none disposes it. */
const models: Partial<Record<StagForm, DeerModel>> = {};
const modelFor = (form: StagForm): DeerModel => (models[form] ??= form === 'fawn' ? fawnModel() : stagModel());

/** Build both forms ahead of time, so the glade doesn't hitch as the heir walks in. */
export function prepareGuardianModels(): void {
	modelFor('old-stag');
	modelFor('fawn');
}

export function createGuardianView(form: StagForm): GuardianView {
	const fawn = form === 'fawn';
	const s = fawn ? 0.85 : 1.35;
	const group = new Group();
	group.name = `guardian:${form}`;
	const outlines: Object3D[] = [];
	const model = modelFor(form);

	// Its own copies of the shared vertex-coloured material: one the tell and the flash tint, and one
	// for the antlers and eyes, whose glow says whether it will fight.
	const hide = withAir(materials.vertex.clone(), 'figure');
	const antlerMat = withAir(materials.vertex.clone(), 'figure');
	antlerMat.emissive.setHex(ANTLER_COLD);
	antlerMat.emissiveIntensity = 0.35;

	/** A joint in `parent`'s frame, wearing one limb of the model. */
	function joint(parent: Object3D, at: readonly [number, number, number], limb: Limb, material = hide): Group {
		const pivot = new Group();
		pivot.position.set(...at);
		const body = new Mesh(limb.body, material);
		body.castShadow = true;
		const outline = new Mesh(limb.outline, OUTLINE);
		outline.name = 'guardian:outline';
		// After every body, so on a faded guardian it stays a rim and doesn't show through.
		outline.renderOrder = 1;
		outline.userData.cutawayRim = true;
		outlines.push(outline);
		pivot.add(outline, body);
		parent.add(pivot);
		return pivot;
	}

	const pose = new Group();
	group.add(pose);
	const figure = new Group();
	figure.scale.setScalar(s);
	pose.add(figure);
	// In front of the heir it fades as one: a faded torso inside a solid neck or outline would still hide them.
	figure.userData.cutawayWhole = true;

	// Body along +z (facing), on four legs hung from hip pivots, each with a knee.
	const torso = joint(figure, [0, DEER.torso, 0], model.torso);
	const legs = DEER.hips.map((at, i) => joint(torso, at, model.legs[i]!.upper));
	const knees = legs.map((hip, i) => joint(hip, i < 2 ? DEER.foreKnee : DEER.hock, model.legs[i]!.lower));
	// Neck and head, with the antlers on the head so a bow carries them down.
	const neck = joint(torso, DEER.neck, model.neck);
	const head = joint(neck, DEER.head, model.head);
	joint(head, [0, 0, 0], model.glow, antlerMat);

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.set(0.8 * s, 1.5 * s, 1);
	group.add(shadow);

	const ring = new Mesh(ringGeometry, TELL);
	// Over the fight's drawn strokes: a warning is never hidden by an effect.
	ring.renderOrder = WARNING_ORDER;
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);

	const mercy = createMercy();
	mercy.dress(figure);
	group.add(mercy.light);

	// Dazed: stars circling the head.
	const stars = new Group();
	stars.position.set(0, 2.3 * s, 0.9 * s);
	stars.visible = false;
	/** Frames left to draw them at no size, so the first daze builds no shader. */
	let unseen = 4;
	for (let i = 0; i < 3; i++) {
		const m = new Mesh(starGeometry, STAR);
		const a = (i / 3) * Math.PI * 2;
		m.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
		// Flat, so the camera above sees each one whole all the way round.
		m.rotation.x = -Math.PI / 2;
		// Drawn even with the stag out of sight, as it is when the heir comes in.
		m.frustumCulled = false;
		stars.add(m);
	}
	group.add(stars);

	// The stag the family slew, standing in the mist behind its fawn: the same model in plain light, built on the first ask.
	let shade: { root: Group; neck: Group; light: ShaderMaterial } | null = null;
	function raiseShade(): NonNullable<typeof shade> {
		const past = modelFor('old-stag');
		// Bright only along its edges and lost towards the hooves, so it is a shape in the mist and not a lamp.
		const light = new ShaderMaterial({
			vertexShader: 'varying vec3 vNormal, vEye; varying float vHigh; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vNormal = normalMatrix * normal; vEye = -v.xyz; vHigh = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * v; }',
			fragmentShader: 'uniform vec3 uColor; uniform float uAmount; varying vec3 vNormal, vEye; varying float vHigh; void main() { float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vEye))); gl_FragColor = vec4(uColor * (0.05 + 0.5 * rim * rim) * smoothstep(0.3, 2.2, vHigh) * uAmount, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
			uniforms: { uColor: { value: new Color(0x9cc8ff) }, uAmount: { value: 0 } },
			transparent: true,
			depthWrite: false,
			blending: AdditiveBlending,
		});
		const part = (parent: Object3D, at: readonly [number, number, number], limb: Limb) => {
			const pivot = new Group();
			pivot.position.set(...at);
			pivot.add(new Mesh(limb.body, light));
			parent.add(pivot);
			return pivot;
		};
		const root = new Group();
		root.name = 'guardian:shade';
		root.scale.setScalar(1.5);
		root.position.set(0, 0, -1.7);
		const body = part(root, [0, DEER.torso, 0], past.torso);
		DEER.hips.forEach((at, i) => part(part(body, at, past.legs[i]!.upper), i < 2 ? DEER.foreKnee : DEER.hock, past.legs[i]!.lower));
		const bow = part(body, DEER.neck, past.neck);
		part(part(bow, DEER.head, past.head), [0, 0, 0], past.glow);
		group.add(root);
		return { root, neck: bow, light };
	}

	let entering: EntrancePose | null = null;
	let clock = 0;
	let flashLeft = 0;
	let fallen = -1;
	// Smoothed pose values.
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

			if (entering) {
				// Timed to the shot, so it is worn as it is and not eased into.
				neckPitch = entering.pitch;
				kneel = entering.kneel;
				neckYaw = lean = 0;
			}

			neck.rotation.set(neckPitch, neckYaw, 0);
			torso.rotation.x = lean + kneel * 0.08;
			torso.position.y = DEER.torso - kneel * 0.72;

			// Legs: a walk cycle scaled by speed, a gallop in a charge, a paw in a charge tell, folded when kneeling.
			const gallop = state === 'charge';
			const stride = gallop ? 0.9 : Math.min(1, speed / 3) * 0.45;
			const rate = gallop ? 16 : 7;
			legs.forEach((hip, i) => {
				const phase = i === 0 || i === 3 ? 0 : Math.PI;
				let a = Math.sin(clock * rate + phase) * stride;
				if (state === 'charge-tell' && i === 0) a = -Math.abs(Math.sin(clock * 14)) * 0.9;
				// Down on its knees: forearms out in front with the shins tucked back, hind legs folded forward.
				const fore = i < 2;
				hip.rotation.x = a * (1 - kneel) + (fore ? -1.25 : -1.05) * kneel;
				// A leg coming forward lifts its foot: the knee bends back, the hock forward.
				const lift = Math.max(0, -Math.sin(clock * rate + phase + 0.9)) * stride;
				const pawing = state === 'charge-tell' && i === 0;
				const bend = fore ? (pawing ? -a * 1.2 : lift * 1.3) : -lift * 0.8;
				knees[i]!.rotation.x = bend * (1 - kneel) + (fore ? 2.55 : -0.5) * kneel;
			});

			mercy.animate(realDt, state === 'kneel', 2.5 * s);

			// Telegraph: red pulse, a closing ring, all on top of the pose.
			ring.visible = tell !== null;
			if (tell !== null) {
				ring.position.z = 0;
				ring.scale.setScalar(1.6 * s + (1 - tell) * 1.6);
				if (state === 'sweep-tell') placeSweepRing(ring, FORMS[form].sweep, tell);
			}
			if (flashLeft > 0) {
				hide.emissive.setHex(FLASH_WHITE);
				hide.emissiveIntensity = 1;
			} else if (tell !== null) {
				hide.emissive.setHex(TELL_RED);
				hide.emissiveIntensity = 0.25 + 0.35 * Math.abs(Math.sin(tell * tell * 18));
			} else {
				hide.emissive.setHex(state === 'kneel' ? MERCY_HIDE : 0x000000);
				hide.emissiveIntensity = 0.32 * mercy.glow();
			}

			antlerMat.emissive.setHex(warm > 0.5 ? ANTLER_WARM : ANTLER_COLD);
			antlerMat.emissiveIntensity = 0.35 + warm * 0.6 + (state === 'kneel' ? Math.sin(clock * 2) * 0.15 : 0);
			if (entering) antlerMat.emissiveIntensity = 0.35 + entering.flare * 2.4;
			const showOutline = entering ? entering.outline : warm < 0.5 && state !== 'fallen';
			for (const o of outlines) o.visible = showOutline;
			// From its first frame, unlit, so its shader is built before the shot is under way.
			if (entering && form === 'fawn') shade ??= raiseShade();
			if (shade) {
				const up = entering?.shade ?? 0;
				shade.root.visible = entering !== null;
				shade.light.uniforms.uAmount!.value = up;
				// It bows its head to the fawn as it goes.
				shade.neck.rotation.x = 0.15 + 0.8 * (1 - up);
			}

			stars.visible = state === 'dazed' || unseen > 0;
			stars.scale.setScalar(state === 'dazed' ? 1 : 0);
			unseen = Math.max(0, unseen - 1);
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
		enter(pose) {
			entering = pose;
		},
		dispose() {
			hide.dispose();
			antlerMat.dispose();
			mercy.dispose();
			shade?.light.dispose();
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

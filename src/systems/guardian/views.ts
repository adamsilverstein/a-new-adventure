import { withAir } from '@art/look/atmosphere';
import {
	AdditiveBlending,
	BackSide,
	type BufferGeometry,
	CircleGeometry,
	Color,
	DoubleSide,
	Group,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	Quaternion,
	RingGeometry,
	ShaderMaterial,
	Vector3,
	type Object3D,
} from 'three';
import { DEER, type DeerModel, fawnModel, type Limb, stagModel } from '@art/creatures/index';
import { dizzyStarGeometry } from '@art/loot';
import { materials } from '@art/materials';
import { WARNING_ORDER } from '@art/strokes';
import type { BrainState } from './brain';
import type { EntrancePose } from './entrance';
import { fallAt, type Side } from './fall';
import { createHuntMarks, type HuntPose } from './hunt-view';
import { createLids, lidGeometry, type LidShape } from './lids';
import { createMercy, MERCY_MOTION } from './mercy';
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


/** How the neck and head are held through a fall, in the group's frame: up while the body goes over, then along the ground with the chin on it and the antlers clear. */
const aimed = (up: Vector3, ahead: Vector3): Quaternion => {
	const y = up.normalize();
	const z = ahead.addScaledVector(y, -ahead.dot(y)).normalize();
	return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
};
type Held = Record<'neckUp' | 'headUp' | 'neckDown' | 'headDown', Quaternion>;
const RIGHT: Held = {
	neckUp: aimed(new Vector3(-0.35, 1, 0.25), new Vector3(0, 0, 1)),
	headUp: aimed(new Vector3(-0.2, 1, 0), new Vector3(0.25, -0.1, 1)),
	neckDown: aimed(new Vector3(0.22, -0.2, 1), new Vector3(1, 0, 0)),
	headDown: aimed(new Vector3(-0.55, 0.85, 0), new Vector3(0.6, 0, 0.8)),
};
/** The same, seen in a mirror. */
const LEFT = Object.fromEntries(Object.entries(RIGHT).map(([k, { x, y, z, w }]) => [k, new Quaternion(x, -y, -z, w)])) as Held;

/** Over the whole socket, so nothing pale is left at the rim. */
const LIDS: Record<StagForm, LidShape> = {
	'old-stag': { at: [0.124, 0.073, 0.154], size: [0.041, 0.05, 0.064], color: 0x4a2f1c, top: 0x6b4426 },
	fawn: { at: [0.122, 0.073, 0.154], size: [0.049, 0.063, 0.082], color: 0x7c4c28, top: 0xa0683a },
};
const lidsOf: Partial<Record<StagForm, BufferGeometry>> = {};

export interface GuardianView {
	group: Group;
	/** The flat rings that warn of its next blow, showing or not. */
	rings: readonly Object3D[];
	/** The strip a charge out of the trees will cross, showing or not. */
	lane?: Object3D;
	/** Per rendered frame: pose follows the brain's state; `tell` is 0..1 through a wind-up. */
	animate(realDt: number, state: BrainState | TrollState, tell: number | null, speed: number): void;
	flash(): void;
	/** Its charges out of the trees (hunt.ts), or null outside them. */
	hunt?(pose: HuntPose | null): void;
	/** The pose of its entrance (entrance.ts), over whatever its state would hold, or null once it is over. */
	enter(pose: EntrancePose | null): void;
	/** Which way it will go over when it falls. */
	leanTo(side: Side): void;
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
	const lids = createLids(head, (lidsOf[form] ??= lidGeometry(LIDS[form])), LIDS[form], hide);

	const marks = createHuntMarks(group, head, 1);
	let hunt: HuntPose | null = null;
	/** How dark it is, as a shape in the trees. */
	let dark = 0;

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
	/** The fall: over on its side, the breath gone out of it, and what is left of the light in its antlers. */
	let roll = 0;
	let breath = 0;
	let light = 1;
	let side: Side = 1;
	const from = { neck: new Quaternion(), head: new Quaternion() };
	const frame = new Quaternion();
	const held = new Quaternion();

	const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

	return {
		group,
		rings: [ring],
		lane: marks.lane,
		animate(realDt, state, tell, speed) {
			clock += realDt;
			if (flashLeft > 0) flashLeft -= realDt;

			// Targets for this state.
			let tPitch = 0;
			let tYaw = 0;
			let tLean = 0;
			let tKneel = 0;
			let tWarm = 0;
			if (state === 'charge-tell' || (state === 'lurk-tell' && hunt?.fixed)) {
				tPitch = state === 'lurk-tell' ? 0.7 : 1.1;
				tLean = 0.12;
			} else if (state === 'bound') {
				tPitch = -0.2;
			} else if (state === 'charge' || state === 'rush') {
				tPitch = 1.2;
				tLean = 0.18;
			} else if (state === 'sweep-tell') {
				tPitch = 0.6;
				tYaw = 0.9;
			} else if (state === 'sweep') {
				tPitch = 0.6;
				tYaw = -1;
			} else if (state === 'dazed' || state === 'skid') {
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
				neckYaw = entering.turn;
				lean = 0;
			}

			if (state === 'fallen') {
				if (fallen < 0) {
					fallen = 0;
					from.neck.copy(torso.quaternion).multiply(neck.quaternion);
					from.head.copy(from.neck).multiply(head.quaternion);
				}
				// With reduced motion it is down at once.
				fallen = MERCY_MOTION.still ? 60 : fallen + realDt;
				({ kneel, roll, breath, light } = fallAt(fallen));
				lean = 0;
			}

			neck.rotation.set(neckPitch, neckYaw, 0);
			torso.rotation.x = lean + kneel * 0.08;
			torso.position.y = DEER.torso - kneel * 0.72;

			// Legs: a walk cycle scaled by speed, a gallop in a charge, a paw in a charge tell, folded when kneeling.
			const gallop = state === 'charge' || state === 'rush' || state === 'bound';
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
				// The legs on top hang down over the others.
				hip.rotation.z = DEER.hips[i]![0] * side > 0 ? -0.42 * side * Math.max(0, roll) : 0;
			});

			mercy.animate(realDt, state === 'kneel', 2.5 * s);

			// Telegraph: red pulse, a closing ring, all on top of the pose.
			ring.visible = tell !== null && !hunt;
			if (ring.visible && tell !== null) {
				ring.position.z = 0;
				ring.scale.setScalar(1.6 * s + (1 - tell) * 1.6);
				if (state === 'sweep-tell') placeSweepRing(ring, FORMS[form].sweep, tell);
			}
			if (flashLeft > 0) {
				hide.emissive.setHex(FLASH_WHITE);
				hide.emissiveIntensity = 1;
			} else if (tell !== null && !hunt) {
				hide.emissive.setHex(TELL_RED);
				hide.emissiveIntensity = 0.25 + 0.35 * Math.abs(Math.sin(tell * tell * 18));
			} else {
				hide.emissive.setHex(state === 'kneel' ? MERCY_HIDE : 0x000000);
				hide.emissiveIntensity = 0.32 * mercy.glow();
			}

			antlerMat.emissive.setHex(warm > 0.5 ? ANTLER_WARM : ANTLER_COLD);
			antlerMat.emissiveIntensity = 0.35 + warm * 0.6 + (state === 'kneel' ? Math.sin(clock * 2) * 0.15 : 0);
			if (entering) antlerMat.emissiveIntensity = 0.35 + entering.flare * 2.4;
			antlerMat.emissiveIntensity *= light;
			dark = ease(dark, hunt?.hidden ? 1 : 0, state === 'rush' ? 20 : 7, realDt);
			hide.color.setScalar(1 - 0.93 * dark);
			antlerMat.color.setScalar(1 - 0.93 * dark);
			antlerMat.emissiveIntensity *= 1 - 0.8 * dark;
			marks.animate(hunt?.dt ?? realDt, hunt);
			const showOutline = entering ? entering.outline : warm < 0.5 && state !== 'fallen' && !hunt?.hidden;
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

			stars.visible = state === 'dazed' || state === 'skid' || unseen > 0;
			stars.scale.setScalar(state === 'dazed' || state === 'skid' ? 1 : 0);
			unseen = Math.max(0, unseen - 1);
			stars.rotation.y = clock * 5;

			// Over on its side, its flank on the grass and not its middle in it.
			pose.rotation.z = side * roll * (Math.PI / 2) * 0.94;
			pose.position.y = roll * 0.3 * s + (hunt?.lift ?? 0);
			// Under where it lies.
			shadow.scale.x = 0.8 * s;
			shadow.position.x = -0.92 * side * roll * s;
			if (fallen >= 0) {
				const { raise, down, lids: shut } = fallAt(fallen);
				const to = side > 0 ? RIGHT : LEFT;
				lids.shut(shut);
				torso.scale.x = 1 - 0.09 * breath;
				// Held against the roll of the body, so its head is still up as it lands.
				frame.copy(pose.quaternion).multiply(torso.quaternion).invert();
				held.slerpQuaternions(from.neck, to.neckUp, raise).slerp(to.neckDown, down);
				neck.quaternion.multiplyQuaternions(frame, held);
				frame.copy(held).invert();
				held.slerpQuaternions(from.head, to.headUp, raise).slerp(to.headDown, down);
				head.quaternion.multiplyQuaternions(frame, held);
			}
		},
		flash() {
			flashLeft = 0.09;
		},
		hunt(pose) {
			hunt = pose;
		},
		enter(pose) {
			entering = pose;
		},
		leanTo(to) {
			side = to;
		},
		dispose() {
			hide.dispose();
			antlerMat.dispose();
			mercy.dispose();
			marks.dispose();
			shade?.light.dispose();
		},
	};
}

import { AnimationClip, Euler, type KeyframeTrack, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import type { Gait } from './body';
import type { BoneName, Rig } from './rig';
import { STROKE_SECONDS, rowPose } from './stroke';

/**
 * The shared clips, authored once. Each is a function of normalised time
 * u in [0, 1] that returns rotation deltas (radians, YXZ Euler) per bone and a
 * hip offset. Deltas sit on top of an heir's rest pose, so the old heir's
 * hunch survives the walk. A gait scales the walk per age: the young bounce,
 * the old plod. `retarget()` bakes them onto one rig.
 */
export type ClipName = 'idle' | 'walk' | 'dash' | 'attack' | 'backhand' | 'slam' | 'thrust' | 'hurt' | 'guard' | 'kneel' | 'row';

type Pose = { rot: Partial<Record<BoneName, [number, number, number]>>; hips?: [number, number, number] };

interface GaitStyle {
	/** Walk cycle length, seconds. */
	cycle: number;
	/** Hip bob multiplier. */
	bob: number;
	/** Leg swing multiplier. */
	stride: number;
	/** Arm swing multiplier. */
	arms: number;
	/** Side-to-side hip roll multiplier. */
	sway: number;
	/** Extra forward lean while walking, radians. */
	lean: number;
}

export const GAITS: Record<Gait, GaitStyle> = {
	bouncy: { cycle: 0.66, bob: 1.9, stride: 1.1, arms: 1.25, sway: 0.8, lean: 0.02 },
	steady: { cycle: 0.8, bob: 1, stride: 1, arms: 1, sway: 1, lean: 0 },
	heavy: { cycle: 0.96, bob: 0.55, stride: 0.72, arms: 0.5, sway: 2.4, lean: 0.06 },
};

interface ClipDef {
	duration(g: GaitStyle): number;
	sample(u: number, g: GaitStyle, rig: Rig): Pose;
	/** Its hips are in this heir's own metres, not the reference's. */
	exact?: true;
}

const TAU = Math.PI * 2;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 0 -> 1 over [a, b], held, then 1 -> 0 over [c, d]. */
const envelope = (u: number, a: number, b: number, c: number, d: number) => ease((u - a) / (b - a)) * (1 - ease((u - c) / (d - c)));

/** Where in each swing clip the blade meets its mark. */
export const CONTACT = 0.3;

const REST: Pose = { rot: {} };
/** The blade drawn back to the right. */
const SWORD_BACK: Pose = { rot: { Spine: [0, -0.2, 0], Chest: [0, -0.45, 0], Head: [0, 0.4, 0], 'UpperArm.R': [-1.3, -1.2, 0], 'LowerArm.R': [-0.5, 0, 0], 'UpperArm.L': [-0.4, 0, 0.2], 'LowerArm.L': [-0.6, 0, 0] } };

const ZERO = [0, 0, 0] as const;
const mix = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t];

/** Between key poses, leaving each fast and settling into the next. */
function keyed(u: number, keys: readonly (readonly [number, Pose])[]): Pose {
	const next = Math.max(1, keys.findIndex(([at]) => at >= u));
	const [u0, a] = keys[next - 1]!;
	const [u1, b] = keys[next]!;
	const t = 1 - Math.pow(1 - Math.min(1, Math.max(0, (u - u0) / (u1 - u0))), 2);
	const rot: Pose['rot'] = {};
	// Every bone any key uses, so a bone missing from one pose still eases to rest there.
	for (const [, pose] of keys) for (const bone of Object.keys(pose.rot) as BoneName[]) rot[bone] = mix(a.rot[bone] ?? ZERO, b.rot[bone] ?? ZERO, t);
	return { rot, hips: mix(a.hips ?? ZERO, b.hips ?? ZERO, t) };
}

/** Reference hip height the clips were authored against (the adult). */
export const REF_HIP_H = 0.92;

export const CLIP_DEFS: Record<ClipName, ClipDef> = {
	idle: {
		duration: () => 3,
		sample(u) {
			const b = Math.sin(TAU * u);
			// Looks around, then touches the brooch (the heirloom) with the free hand.
			const touch = envelope(u, 0.45, 0.6, 0.8, 0.95);
			return {
				rot: {
					Chest: [0.02 * b, 0, 0],
					Head: [0, 0.5 * Math.sin(TAU * u * 2) * (1 - touch), 0],
					'UpperArm.L': [-1.0 * touch, 0, -0.35 * touch],
					'LowerArm.L': [-1.6 * touch, 0.3 * touch, 0],
					Cape: [0.04 * b, 0, 0],
				},
				hips: [0, 0.008 * b, 0],
			};
		},
	},
	walk: {
		duration: (g) => g.cycle,
		sample(u, g) {
			const s = Math.sin(TAU * u);
			const c = Math.cos(TAU * u);
			const k = g.stride;
			const a = g.arms;
			return {
				rot: {
					Hips: [0, 0.1 * s, 0.04 * s * g.sway],
					Spine: [0.04 + g.lean, -0.12 * s, -0.03 * s * (g.sway - 1)],
					Head: [-0.04 * Math.cos(2 * TAU * u) * (g.bob - 1), 0.06 * s, 0],
					'UpperLeg.L': [-0.55 * s * k, 0, 0],
					'LowerLeg.L': [0.1 + 0.75 * k * Math.max(0, c), 0, 0],
					'Foot.L': [-0.25 * Math.max(0, c), 0, 0],
					'UpperLeg.R': [0.55 * s * k, 0, 0],
					'LowerLeg.R': [0.1 + 0.75 * k * Math.max(0, -c), 0, 0],
					'Foot.R': [-0.25 * Math.max(0, -c), 0, 0],
					'UpperArm.L': [0.5 * s * a, 0, 0],
					'LowerArm.L': [-0.3 - 0.15 * a * Math.max(0, -s), 0, 0],
					'UpperArm.R': [-0.5 * s * a, 0, 0],
					'LowerArm.R': [-0.3 - 0.15 * a * Math.max(0, s), 0, 0],
					Cape: [(0.18 + 0.06 * Math.cos(2 * TAU * u)) * Math.min(1, g.bob), 0, 0.04 * s],
				},
				// Up as the legs pass, down on contact; the gait sets how much.
				hips: [0.012 * s * (g.sway - 1), (0.035 * Math.cos(2 * TAU * u) - 0.01) * g.bob, 0],
			};
		},
	},
	dash: {
		duration: () => 0.4,
		sample(u) {
			const w = envelope(u, 0.02, 0.18, 0.62, 1);
			return {
				rot: {
					Spine: [0.35 * w, 0, 0],
					Chest: [0.2 * w, 0, 0],
					Neck: [-0.25 * w, 0, 0],
					Head: [-0.2 * w, 0, 0],
					'UpperLeg.L': [-0.95 * w, 0, 0],
					'LowerLeg.L': [0.5 * w, 0, 0],
					'UpperLeg.R': [0.75 * w, 0, 0],
					'LowerLeg.R': [0.7 * w, 0, 0],
					'Foot.R': [0.4 * w, 0, 0],
					'UpperArm.L': [0.95 * w, 0, 0.3 * w],
					'UpperArm.R': [0.95 * w, 0, -0.3 * w],
					'LowerArm.L': [-0.2 * w, 0, 0],
					'LowerArm.R': [-0.2 * w, 0, 0],
					Cape: [1.15 * w, 0, 0],
				},
				hips: [0, -0.11 * w, 0],
			};
		},
	},
	// The blow lands the moment it is asked for, so each swing is drawn from its contact: the player starts
	// these at CONTACT, holds there through the hit pause, and the follow-through carries the weight.
	attack: {
		duration: () => 0.42,
		sample: (u) =>
			keyed(u, [
				[0, SWORD_BACK],
				[CONTACT, { rot: { Spine: [0.16, 0.05, 0], Chest: [0.05, 0.1, 0], 'UpperArm.R': [-1.5, 0.15, 0], 'LowerArm.R': [-0.1, 0, 0], 'UpperArm.L': [0.35, 0, 0.5], 'LowerArm.L': [-0.6, 0, 0], 'UpperLeg.L': [-0.7, 0, 0], 'LowerLeg.L': [0.55, 0, 0], 'UpperLeg.R': [0.5, 0, 0], 'LowerLeg.R': [0.3, 0, 0], Cape: [0.55, -0.35, 0] }, hips: [0, -0.1, 0.05] }],
				[0.5, { rot: { Hips: [0, 0.2, 0], Spine: [0.2, 0.3, 0.05], Chest: [0.08, 0.5, 0], Head: [0, -0.6, 0], 'UpperArm.R': [-1.35, 1.25, 0], 'LowerArm.R': [-0.25, 0, 0], 'UpperArm.L': [0.75, 0, 0.6], 'LowerArm.L': [-0.8, 0, 0], 'UpperLeg.L': [-0.8, 0, 0], 'LowerLeg.L': [0.7, 0, 0], 'UpperLeg.R': [0.6, 0, 0], 'LowerLeg.R': [0.35, 0, 0], Cape: [0.4, 0.5, 0] }, hips: [0, -0.13, 0.06] }],
				[0.74, { rot: { Hips: [0, 0.16, 0], Spine: [0.16, 0.26, 0.04], Chest: [0.06, 0.42, 0], Head: [0, -0.5, 0], 'UpperArm.R': [-1.1, 1.15, 0], 'LowerArm.R': [-0.4, 0, 0], 'UpperArm.L': [0.55, 0, 0.45], 'LowerArm.L': [-0.7, 0, 0], 'UpperLeg.L': [-0.65, 0, 0], 'LowerLeg.L': [0.6, 0, 0], 'UpperLeg.R': [0.45, 0, 0], 'LowerLeg.R': [0.3, 0, 0], Cape: [0.2, 0.2, 0] }, hips: [0, -0.1, 0.04] }],
				[1, REST],
			]),
	},
	backhand: {
		duration: () => 0.42,
		sample: (u) =>
			keyed(u, [
				[0, { rot: { Chest: [0, 0.5, 0], 'UpperArm.R': [-1.3, 1.2, 0] } }],
				[CONTACT, { rot: { Spine: [0.14, -0.05, 0], Chest: [0.05, 0, 0], 'UpperArm.R': [-1.55, 0, 0], 'LowerArm.R': [-0.05, 0, 0], 'UpperArm.L': [-0.6, 0.3, 0], 'LowerArm.L': [-1, 0, 0], 'UpperLeg.R': [-0.65, 0, 0], 'LowerLeg.R': [0.55, 0, 0], 'UpperLeg.L': [0.5, 0, 0], 'LowerLeg.L': [0.3, 0, 0], Cape: [0.55, 0.35, 0] }, hips: [0, -0.09, 0.05] }],
				[0.5, { rot: { Hips: [0, -0.3, 0], Spine: [0.05, -0.35, -0.06], Chest: [-0.05, -0.55, 0], Head: [0, 0.75, 0], 'UpperArm.R': [-1.75, -1.15, 0], 'LowerArm.R': [-0.1, 0, 0], 'UpperArm.L': [-0.2, 0, 0.55], 'LowerArm.L': [-0.9, 0, 0], 'UpperLeg.R': [-0.7, 0, 0], 'LowerLeg.R': [0.65, 0, 0], 'UpperLeg.L': [0.6, 0, 0], 'LowerLeg.L': [0.35, 0, 0], Cape: [0.4, -0.5, 0] }, hips: [0, -0.1, 0.06] }],
				[0.74, { rot: { Hips: [0, -0.24, 0], Spine: [0.05, -0.3, -0.04], Chest: [-0.03, -0.45, 0], Head: [0, 0.6, 0], 'UpperArm.R': [-1.45, -1.05, 0], 'LowerArm.R': [-0.25, 0, 0], 'UpperArm.L': [-0.15, 0, 0.4], 'LowerArm.L': [-0.7, 0, 0], 'UpperLeg.R': [-0.55, 0, 0], 'LowerLeg.R': [0.5, 0, 0], 'UpperLeg.L': [0.45, 0, 0], 'LowerLeg.L': [0.3, 0, 0], Cape: [0.2, -0.2, 0] }, hips: [0, -0.08, 0.04] }],
				[1, REST],
			]),
	},
	slam: {
		// The combo's last blow: both hands, brought down from overhead, and a long crouch over the blade.
		duration: () => 0.6,
		sample: (u) =>
			keyed(u, [
				[0, { rot: { Spine: [-0.3, 0, 0], 'UpperArm.R': [-2.8, 0, 0], 'UpperArm.L': [-2.7, 0, 0] } }],
				[CONTACT, { rot: { Spine: [0.4, 0.1, 0], Chest: [0.25, 0.1, 0], Head: [-0.35, 0, 0], 'UpperArm.R': [-1.45, 0.3, 0], 'LowerArm.R': [-0.1, 0, 0], 'UpperArm.L': [-1.45, -0.5, 0], 'LowerArm.L': [-0.35, 0, 0], 'UpperLeg.L': [-1.05, 0, 0], 'LowerLeg.L': [1, 0, 0], 'UpperLeg.R': [0.55, 0, 0], 'LowerLeg.R': [0.75, 0, 0], Cape: [0.95, 0, 0] }, hips: [0, -0.2, 0.08] }],
				[0.42, { rot: { Spine: [0.62, 0.15, 0], Chest: [0.35, 0.2, 0], Head: [-0.6, 0, 0], 'UpperArm.R': [-1, 0.45, 0], 'LowerArm.R': [-0.05, 0, 0], 'UpperArm.L': [-1, -0.6, 0], 'LowerArm.L': [-0.4, 0, 0], 'UpperLeg.L': [-1.3, 0, 0], 'LowerLeg.L': [1.3, 0, 0], 'UpperLeg.R': [0.5, 0, 0], 'LowerLeg.R': [1.05, 0, 0], Cape: [0.5, 0, 0] }, hips: [0, -0.3, 0.1] }],
				[0.72, { rot: { Spine: [0.55, 0.12, 0], Chest: [0.3, 0.15, 0], Head: [-0.5, 0, 0], 'UpperArm.R': [-0.95, 0.4, 0], 'LowerArm.R': [-0.1, 0, 0], 'UpperArm.L': [-0.8, -0.4, 0], 'LowerArm.L': [-0.4, 0, 0], 'UpperLeg.L': [-1.15, 0, 0], 'LowerLeg.L': [1.15, 0, 0], 'UpperLeg.R': [0.45, 0, 0], 'LowerLeg.R': [0.9, 0, 0], Cape: [0.15, 0, 0] }, hips: [0, -0.26, 0.09] }],
				[1, REST],
			]),
	},
	thrust: {
		// The dash strike: the whole body behind the point.
		duration: () => 0.5,
		sample: (u) =>
			keyed(u, [
				[0, { rot: { Spine: [0.35, -0.5, 0], 'UpperArm.R': [0.5, 0, 0] } }],
				[CONTACT, { rot: { Hips: [0, -0.35, 0], Spine: [0.5, 0.3, 0], Chest: [0.2, 0.35, 0], Head: [-0.45, -0.3, 0], 'UpperArm.R': [-1.85, 0, 0], 'LowerArm.R': [0, 0, 0], 'UpperArm.L': [1.15, 0, 0.45], 'LowerArm.L': [-0.1, 0, 0], 'UpperLeg.L': [-1.25, 0, 0], 'LowerLeg.L': [0.95, 0, 0], 'UpperLeg.R': [0.95, 0, 0], 'LowerLeg.R': [0.2, 0, 0], 'Foot.R': [0.4, 0, 0], Cape: [1.1, 0, 0] }, hips: [0, -0.24, 0.12] }],
				[0.62, { rot: { Hips: [0, -0.3, 0], Spine: [0.45, 0.28, 0], Chest: [0.15, 0.3, 0], Head: [-0.4, -0.25, 0], 'UpperArm.R': [-1.7, 0.1, 0], 'LowerArm.R': [-0.1, 0, 0], 'UpperArm.L': [0.95, 0, 0.4], 'LowerArm.L': [-0.2, 0, 0], 'UpperLeg.L': [-1.2, 0, 0], 'LowerLeg.L': [1.05, 0, 0], 'UpperLeg.R': [0.85, 0, 0], 'LowerLeg.R': [0.25, 0, 0], 'Foot.R': [0.35, 0, 0], Cape: [0.5, 0, 0] }, hips: [0, -0.24, 0.1] }],
				[1, REST],
			]),
	},
	hurt: {
		// Folded round the blow, arms flung out, then a stagger back to guard.
		duration: () => 0.42,
		sample: (u) =>
			keyed(u, [
				[0, { rot: { Spine: [-0.45, 0.2, 0.1], Chest: [-0.35, 0.15, 0], Neck: [0.2, 0, 0], Head: [0.45, 0.3, 0], 'UpperArm.L': [-0.7, 0, 1.1], 'LowerArm.L': [-0.5, 0, 0], 'UpperArm.R': [-0.7, 0, -1.1], 'LowerArm.R': [-0.5, 0, 0], 'UpperLeg.L': [-0.75, 0, 0], 'LowerLeg.L': [0.8, 0, 0], 'UpperLeg.R': [-0.15, 0, 0], 'LowerLeg.R': [0.7, 0, 0], Cape: [-0.1, 0, 0] }, hips: [0, -0.08, -0.08] }],
				[0.45, { rot: { Spine: [0.4, 0.1, 0.05], Chest: [0.25, 0.1, 0], Head: [0.2, 0.1, 0], 'UpperArm.L': [-0.6, 0, 0.5], 'LowerArm.L': [-0.9, 0, 0], 'UpperArm.R': [-0.3, 0, -0.5], 'LowerArm.R': [-0.6, 0, 0], 'UpperLeg.L': [-0.5, 0, 0], 'LowerLeg.L': [0.8, 0, 0], 'UpperLeg.R': [0.3, 0, 0], 'LowerLeg.R': [0.6, 0, 0], Cape: [0.4, 0, 0] }, hips: [0, -0.14, 0] }],
				[1, REST],
			]),
	},
	guard: {
		// A blow taken on the shield: the board across the chest, weight low behind it, then pushed back out.
		duration: () => 0.42,
		sample: (u) =>
			keyed(u, [
				[0, { rot: { Spine: [0.12, -0.2, 0], Chest: [0.1, -0.15, 0], Head: [0.1, 0.3, 0], 'UpperArm.L': [-0.75, -1.35, 0], 'LowerArm.L': [-1.75, 0, 0], 'UpperArm.R': [0.5, 0, -0.35], 'LowerArm.R': [-0.5, 0, 0], 'UpperLeg.L': [-0.8, 0, 0], 'LowerLeg.L': [0.85, 0, 0], 'UpperLeg.R': [0.5, 0, 0], 'LowerLeg.R': [0.35, 0, 0], Cape: [0.35, 0, 0] }, hips: [0, -0.13, -0.05] }],
				[0.45, { rot: { Spine: [0.2, -0.1, 0], Chest: [0.12, -0.05, 0], Head: [0, 0.15, 0], 'UpperArm.L': [-1, -1.3, 0], 'LowerArm.L': [-1.5, 0, 0], 'UpperArm.R': [0.25, 0, -0.25], 'LowerArm.R': [-0.5, 0, 0], 'UpperLeg.L': [-0.6, 0, 0], 'LowerLeg.L': [0.65, 0, 0], 'UpperLeg.R': [0.35, 0, 0], 'LowerLeg.R': [0.3, 0, 0], Cape: [0.15, 0, 0] }, hips: [0, -0.09, 0.03] }],
				[1, REST],
			]),
	},
	kneel: {
		// Down on the right knee over the first 40%, then held: play it once and
		// clamp, then cross-fade back to idle. Used at the family stash.
		duration: () => 1.2,
		sample(u) {
			const d = ease(u / 0.4);
			return {
				rot: {
					Spine: [0.18 * d, 0, 0],
					Chest: [0.08 * d, 0, 0],
					Neck: [0.15 * d, 0, 0],
					Head: [0.3 * d, 0, 0],
					'UpperLeg.L': [-1.45 * d, 0, 0],
					'LowerLeg.L': [1.4 * d, 0, 0],
					'Foot.L': [0.05 * d, 0, 0],
					'UpperLeg.R': [0.12 * d, 0, 0],
					'LowerLeg.R': [1.5 * d, 0, 0],
					'Foot.R': [-0.6 * d, 0, 0],
					'UpperArm.L': [-0.75 * d, 0, -0.1 * d],
					'LowerArm.L': [-0.7 * d, 0, 0],
					'UpperArm.R': [-0.35 * d, 0, 0],
					'LowerArm.R': [-0.4 * d, 0, 0],
					Cape: [0.1 * d, 0, 0],
				},
				hips: [0, -0.39 * d, 0],
			};
		},
	},
	// One pull of the oars, over and over.
	row: { duration: () => STROKE_SECONDS, sample: (u, _, rig) => rowPose(u, rig), exact: true },
};

export const CLIP_NAMES = Object.keys(CLIP_DEFS) as ClipName[];

const FPS = 30;

/**
 * Bake a shared clip onto one rig: absolute = rest * delta for rotations, and
 * rest + delta scaled by hip height for the hips. This is the retarget step;
 * the output is a plain clip any glTF runtime can play.
 */
export function retarget(name: ClipName, rig: Rig, gait: Gait = 'steady'): AnimationClip {
	const def = CLIP_DEFS[name];
	const g = GAITS[gait];
	const duration = def.duration(g);
	const frames = Math.round(duration * FPS) + 1;
	const times = Float32Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * duration);
	const samples = Array.from(times, (t) => def.sample(t / duration, g, rig));
	const bonesUsed = new Set<BoneName>();
	for (const s of samples) for (const b of Object.keys(s.rot) as BoneName[]) bonesUsed.add(b);

	const tracks: KeyframeTrack[] = [];
	const q = new Quaternion();
	const e = new Euler();
	for (const bone of bonesUsed) {
		const values = new Float32Array(frames * 4);
		samples.forEach((s, i) => {
			const r = s.rot[bone] ?? [0, 0, 0];
			q.setFromEuler(e.set(r[0], r[1], r[2], 'YXZ'));
			q.premultiply(rig.rest[bone].quaternion);
			q.toArray(values, i * 4);
		});
		tracks.push(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
	}
	const scale = def.exact ? 1 : rig.hipH / REF_HIP_H;
	const hips = new Float32Array(frames * 3);
	const v = new Vector3();
	samples.forEach((s, i) => {
		v.fromArray(s.hips ?? [0, 0, 0]).multiplyScalar(scale).add(rig.rest.Hips.position);
		v.toArray(hips, i * 3);
	});
	tracks.push(new VectorKeyframeTrack('Hips.position', times, hips));
	return new AnimationClip(name, duration, tracks);
}

import { AnimationClip, Euler, type KeyframeTrack, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import type { BoneName, Rig } from './rig';

/**
 * The shared clips, authored once. Each is a function of normalised time
 * u in [0, 1] that returns rotation deltas (radians, YXZ Euler) per bone and a
 * hip offset. Deltas sit on top of a variant's rest pose, so the old heir's
 * hunch survives his walk. `retarget()` bakes them onto one rig.
 */
export type ClipName = 'idle' | 'walk' | 'dash' | 'attack';

type Pose = { rot: Partial<Record<BoneName, [number, number, number]>>; hips?: [number, number, number] };

interface ClipDef {
	duration: number;
	sample(u: number): Pose;
}

const TAU = Math.PI * 2;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 0 -> 1 over [a, b], held, then 1 -> 0 over [c, d]. */
const envelope = (u: number, a: number, b: number, c: number, d: number) => ease((u - a) / (b - a)) * (1 - ease((u - c) / (d - c)));

/** Reference hip height the clips were authored against (the adult). */
export const REF_HIP_H = 0.92;

export const CLIP_DEFS: Record<ClipName, ClipDef> = {
	idle: {
		duration: 3,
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
		duration: 0.8,
		sample(u) {
			const s = Math.sin(TAU * u);
			const c = Math.cos(TAU * u);
			return {
				rot: {
					Hips: [0, 0.1 * s, 0.04 * s],
					Spine: [0.04, -0.12 * s, 0],
					Head: [0, 0.06 * s, 0],
					'UpperLeg.L': [-0.55 * s, 0, 0],
					'LowerLeg.L': [0.1 + 0.75 * Math.max(0, c), 0, 0],
					'Foot.L': [-0.25 * Math.max(0, c), 0, 0],
					'UpperLeg.R': [0.55 * s, 0, 0],
					'LowerLeg.R': [0.1 + 0.75 * Math.max(0, -c), 0, 0],
					'Foot.R': [-0.25 * Math.max(0, -c), 0, 0],
					'UpperArm.L': [0.5 * s, 0, 0],
					'LowerArm.L': [-0.3 - 0.15 * Math.max(0, -s), 0, 0],
					'UpperArm.R': [-0.5 * s, 0, 0],
					'LowerArm.R': [-0.3 - 0.15 * Math.max(0, s), 0, 0],
					Cape: [0.18 + 0.06 * Math.cos(2 * TAU * u), 0, 0.04 * s],
				},
				// Bouncy: up as the legs pass, down on contact.
				hips: [0, 0.035 * Math.cos(2 * TAU * u) - 0.01, 0],
			};
		},
	},
	dash: {
		duration: 0.4,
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
	attack: {
		duration: 0.45,
		sample(u) {
			// Windup to the right, fast horizontal slash across, recover.
			const raise = envelope(u, 0, 0.25, 0.65, 1);
			const sweep = u < 0.3 ? -1.25 * ease(u / 0.3) : u < 0.5 ? -1.25 + 2.3 * ease((u - 0.3) / 0.2) : 1.05 * (1 - ease((u - 0.5) / 0.5));
			const strike = envelope(u, 0.28, 0.4, 0.55, 0.9);
			return {
				rot: {
					Spine: [0.12 * strike, 0.15 * sweep, 0],
					Chest: [0, 0.3 * sweep, 0],
					Head: [0, -0.3 * sweep, 0],
					'UpperArm.R': [-1.45 * raise, 0.85 * sweep * raise, 0],
					'LowerArm.R': [-0.5 * raise * (1 - strike), 0, 0],
					'UpperArm.L': [-0.5 * strike, 0, 0.35 * raise],
					'LowerArm.L': [-0.6 * raise, 0, 0],
					'UpperLeg.L': [-0.4 * raise, 0, 0],
					'LowerLeg.L': [0.35 * raise, 0, 0],
					'UpperLeg.R': [0.3 * raise, 0, 0],
					'LowerLeg.R': [0.25 * raise, 0, 0],
					Cape: [0.15 + 0.35 * strike, -0.2 * sweep, 0],
				},
				hips: [0, -0.05 * raise, 0],
			};
		},
	},
};

export const CLIP_NAMES = Object.keys(CLIP_DEFS) as ClipName[];

const FPS = 30;

/**
 * Bake a shared clip onto one rig: absolute = rest * delta for rotations, and
 * rest + delta scaled by leg length for the hips. This is the retarget step;
 * the output is a plain clip any glTF runtime can play.
 */
export function retarget(name: ClipName, rig: Rig): AnimationClip {
	const def = CLIP_DEFS[name];
	const frames = Math.round(def.duration * FPS) + 1;
	const times = Float32Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * def.duration);
	const samples = Array.from(times, (t) => def.sample(t / def.duration));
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
	const scale = rig.hipH / REF_HIP_H;
	const hips = new Float32Array(frames * 3);
	const v = new Vector3();
	samples.forEach((s, i) => {
		v.fromArray(s.hips ?? [0, 0, 0]).multiplyScalar(scale).add(rig.rest.Hips.position);
		v.toArray(hips, i * 3);
	});
	tracks.push(new VectorKeyframeTrack('Hips.position', times, hips));
	return new AnimationClip(name, def.duration, tracks);
}

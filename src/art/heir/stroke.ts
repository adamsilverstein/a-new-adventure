import { Euler, Quaternion, Vector3 } from 'three';
import type { Rig } from './rig';

/** Sitting in a rowing boat, pulling two oars (#724). The boat's oars and the heir's hands follow the same stroke. */

/** Seconds from one pull to the next. */
export const STROKE_SECONDS = 1;
/** Parts of a stroke: the blades go in, pull, come out, and swing forward again. */
const IN = 0.02;
const PULL = 0.14;
const OUT = 0.58;
const CLEAR = 0.68;

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** A moment of the stroke, `u` from 0 to 1. `swing`: the hands from full reach (-1) to the chest (1). `dip`: the blades from clear of the water (0) to under it (1). `pull`: how hard. */
export function stroke(u: number): { swing: number; dip: number; pull: number } {
	const swing = u < OUT ? 2 * ease((u - PULL) / (OUT - PULL)) - 1 : 1 - 2 * ease((u - OUT) / (1 - OUT));
	const dip = ease((u - IN) / (PULL - IN)) * (1 - ease((u - OUT) / (CLEAR - OUT)));
	const pull = u > PULL && u < OUT ? Math.sin(((u - PULL) / (OUT - PULL)) * Math.PI) : 0;
	return { swing, dip, pull };
}

/** Where an oar turns, from the middle of the boat, metres, on the heir's left; how far in from there the hands hold it; and its turn, radians. */
export const OAR = { at: [0.56, 0.42, 0.22], hold: 0.34 } as const;
export function oarTurn({ swing, dip }: { swing: number; dip: number }): { sweep: number; droop: number } {
	return { sweep: 0.08 + swing * 0.62, droop: -0.04 + 0.32 * dip };
}

/** Metres on screen for each metre of the model: player/ draws the heir this much larger. */
const DRAWN = 1.15;
/** Metres from the wrist to the middle of a closed hand. */
const PALM = 0.07;
/** Where the hips are on the thwart, in the model's metres. Whoever has arms shorter than `arms` sits that much further forward. */
const SEAT = { y: 0.35, z: -0.2, arms: 0.55 };

type Turn = [number, number, number];

const X = new Vector3(1, 0, 0);
const pitched = (v: Vector3, by: number) => v.clone().applyAxisAngle(X, by);
const pitch = (q: Quaternion) => 2 * Math.atan2(q.x, q.w);

/** The left arm's turns, over its rest, that put the hand at `hand` for a back leaning `lean` from the hips up. */
function reach(rest: Rig['rest'], hand: Vector3, lean: number, seat: number): { upper: Turn; lower: Turn } {
	const spine = pitch(rest.Spine.quaternion) + lean * 0.6;
	const chest = spine + pitch(rest.Chest.quaternion) + lean * 0.4;
	const shoulder = new Vector3(0, SEAT.y, seat).add(rest.Spine.position).add(pitched(rest.Chest.position, spine)).add(pitched(rest['UpperArm.L'].position, chest));
	const to = pitched(hand.clone().sub(shoulder), -chest);
	to.setLength(to.length() - PALM);
	const a = -rest['LowerArm.L'].position.y;
	const b = -rest['Hand.L'].position.y;
	const far = Math.min(to.length(), (a + b) * 0.995);
	const bend = Math.PI - Math.acos((a * a + b * b - far * far) / (2 * a * b));
	const straight = new Vector3(0, -a - b * Math.cos(bend), b * Math.sin(bend)).normalize();
	const over = (bone: 'UpperArm.L' | 'LowerArm.L', turn: Quaternion): Turn => {
		const e = new Euler().setFromQuaternion(rest[bone].quaternion.clone().invert().multiply(turn), 'YXZ');
		return [e.x, e.y, e.z];
	};
	return { upper: over('UpperArm.L', new Quaternion().setFromUnitVectors(straight, to.normalize())), lower: over('LowerArm.L', new Quaternion().setFromAxisAngle(X, -bend)) };
}

/** The heir's pose at `u` of a stroke, for `clips.ts`: seated, feet braced, hands on the oars. */
export function rowPose(u: number, { rest }: Pick<Rig, 'rest'>): { rot: Record<'Spine' | 'Chest' | 'Neck' | 'Head' | 'UpperArm.L' | 'LowerArm.L' | 'UpperArm.R' | 'LowerArm.R' | 'UpperLeg.L' | 'LowerLeg.L' | 'Foot.L' | 'UpperLeg.R' | 'LowerLeg.R' | 'Foot.R' | 'Cape', Turn>; hips: Turn } {
	const s = stroke(u);
	const lean = 0.08 - 0.4 * s.swing;
	const { sweep, droop } = oarTurn(s);
	const [px, py, pz] = OAR.at;
	const seat = SEAT.z + Math.max(0, SEAT.arms + rest['LowerArm.L'].position.y + rest['Hand.L'].position.y);
	const hand = new Vector3(
		(px - OAR.hold * Math.cos(sweep) * Math.cos(droop)) / DRAWN,
		(py + OAR.hold * Math.sin(droop)) / DRAWN,
		(pz - OAR.hold * Math.sin(sweep) * Math.cos(droop)) / DRAWN,
	);
	const { upper, lower } = reach(rest, hand, lean, seat);
	return {
		rot: {
			Spine: [lean * 0.6, 0, 0],
			Chest: [lean * 0.4, 0, 0],
			Neck: [-lean * 0.4, 0, 0],
			Head: [-lean * 0.4, 0, 0],
			'UpperArm.L': upper,
			'LowerArm.L': lower,
			'UpperArm.R': [upper[0], -upper[1], -upper[2]],
			'LowerArm.R': [lower[0], -lower[1], -lower[2]],
			'UpperLeg.L': [-2.15, 0.34, 0],
			'LowerLeg.L': [2, 0, 0],
			'Foot.L': [0.15, 0, 0],
			'UpperLeg.R': [-2.15, -0.34, 0],
			'LowerLeg.R': [2, 0, 0],
			'Foot.R': [0.15, 0, 0],
			Cape: [0.1 + Math.max(0, -lean), 0, 0],
		},
		hips: [0, SEAT.y - rest.Hips.position.y, seat],
	};
}

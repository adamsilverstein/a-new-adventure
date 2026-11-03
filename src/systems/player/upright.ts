import { type Camera, Vector3 } from 'three';

/** Never roll the heir further than this, radians, whatever the camera does. */
const MAX_ROLL = 0.6;
const STEP = 0.1;
const feet = new Vector3();
const head = new Vector3();

/** Screen-space sideways lean of a `height` m upright at `at`, rolled by `roll` about world z: head x minus feet x, in aspect-corrected units. */
function lean(camera: Camera, aspect: number, at: Vector3, height: number, roll: number): number {
	feet.copy(at).project(camera);
	head.set(at.x - Math.sin(roll) * height, at.y + Math.cos(roll) * height, at.z).project(camera);
	return (head.x - feet.x) * aspect;
}

/**
 * Roll about world z that makes a figure standing at `at` look upright on screen. The wide
 * view splays verticals near its sides, so a heir pressed to an east or west wall looked
 * like it had tipped over (#208). A few secant steps; the lean is smooth in the roll.
 */
export function uprightRoll(camera: Camera, aspect: number, at: Vector3, height = 1.8): number {
	let r0 = 0;
	let r1 = STEP;
	let a = lean(camera, aspect, at, height, r0);
	let b = lean(camera, aspect, at, height, r1);
	for (let i = 0; i < 3; i++) {
		if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-9) break;
		const r = r1 - (b * (r1 - r0)) / (b - a);
		[r0, a, r1] = [r1, b, r];
		b = lean(camera, aspect, at, height, r1);
	}
	return Number.isFinite(r1) ? Math.max(-MAX_ROLL, Math.min(MAX_ROLL, r1)) : 0;
}

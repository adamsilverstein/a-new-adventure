import type { Vec2 } from '@core/types';

/** Camera pose: pitch down from horizontal, distance from the look-at point, vertical field of view. */
export interface CameraRig {
	pitchDeg: number;
	distance: number;
	fovDeg: number;
}

export const RIG: CameraRig = { pitchDeg: 52, distance: 16.5, fovDeg: 40 };

/** Offset from the look-at point to the camera: above and towards +z (south). */
export function rigOffset(rig: CameraRig): { x: number; y: number; z: number } {
	const p = (rig.pitchDeg * Math.PI) / 180;
	return { x: 0, y: rig.distance * Math.sin(p), z: rig.distance * Math.cos(p) };
}

/**
 * Approximate half-size of the visible ground around the look-at point. `near` is how far
 * the view reaches towards the camera (south): less than `z`, since the camera looks down
 * at an angle and the near edge of the frame is the steeper ray.
 */
export function groundHalfExtents(rig: CameraRig, aspect: number): Vec2 & { near: number } {
	const halfFov = (rig.fovDeg * Math.PI) / 360;
	const half = Math.tan(halfFov) * rig.distance;
	const p = (rig.pitchDeg * Math.PI) / 180;
	const near = rig.distance * Math.cos(p) - (rig.distance * Math.sin(p)) / Math.tan(p + halfFov);
	return { x: half * aspect, z: half / Math.sin(p), near };
}

/** Metres of standing scenery at the foot of a low picture that are left whole, grass and planks. */
const FOOT = 0.6;

/**
 * How far from the lens a low shot starts to draw. Woods round a room are one mesh and can't fade, so a leaf by the
 * lens would fill a corner. It stays short of the nearest ground in the picture, and is 0 for a shot from above.
 */
export function lensClear(height: number, pitchDeg: number): number {
	const half = (RIG.fovDeg * Math.PI) / 360;
	const down = (pitchDeg * Math.PI) / 180 + half;
	const low = Math.min(1, Math.max(0, (30 - pitchDeg) / 10));
	return (low * Math.max(0, height - FOOT) * Math.cos(half)) / Math.sin(down);
}

/**
 * Keep the view inside the room plus `margin`, so walls frame the screen
 * rather than void. A room smaller than the view is centred on that axis.
 * With `half.near`, the view follows the heir far enough south to keep the
 * south wall and its exits in frame (#208).
 */
export function clampToRoom(target: Vec2, room: { width: number; depth: number }, half: Vec2 & { near?: number }, margin = 1): Vec2 {
	const limit = (size: number, h: number) => Math.max(0, size / 2 + margin - h);
	const lx = limit(room.width, half.x);
	const lz = limit(room.depth, half.z);
	const south = Math.max(lz, limit(room.depth, half.near ?? half.z));
	return { x: Math.max(-lx, Math.min(lx, target.x)), z: Math.max(-lz, Math.min(south, target.z)) };
}

/** Lead the heir slightly along its velocity, capped at `max` metres. `stride`: 1 at full stride, when the view reaches further ahead to give the same time to react. */
export function lookAhead(velocity: Vec2, stride = 0): Vec2 {
	const seconds = 0.12 + 0.17 * stride;
	const max = 1.2 + 1.4 * stride;
	const x = velocity.x * seconds;
	const z = velocity.z * seconds;
	const l = Math.hypot(x, z);
	return l > max ? { x: (x / l) * max, z: (z / l) * max } : { x, z };
}

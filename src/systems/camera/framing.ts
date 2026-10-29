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

/** Approximate half-size of the visible ground around the look-at point. */
export function groundHalfExtents(rig: CameraRig, aspect: number): Vec2 {
	const half = Math.tan((rig.fovDeg * Math.PI) / 360) * rig.distance;
	const p = (rig.pitchDeg * Math.PI) / 180;
	return { x: half * aspect, z: half / Math.sin(p) };
}

/**
 * Keep the view inside the room plus `margin`, so walls frame the screen
 * rather than void. A room smaller than the view is centred on that axis.
 */
export function clampToRoom(target: Vec2, room: { width: number; depth: number }, half: Vec2, margin = 1): Vec2 {
	const limit = (size: number, h: number) => Math.max(0, size / 2 + margin - h);
	const lx = limit(room.width, half.x);
	const lz = limit(room.depth, half.z);
	return { x: Math.max(-lx, Math.min(lx, target.x)), z: Math.max(-lz, Math.min(lz, target.z)) };
}

/** Lead the heir slightly along its velocity, capped at `max` metres. */
export function lookAhead(velocity: Vec2, seconds = 0.12, max = 1.2): Vec2 {
	const x = velocity.x * seconds;
	const z = velocity.z * seconds;
	const l = Math.hypot(x, z);
	return l > max ? { x: (x / l) * max, z: (z / l) * max } : { x, z };
}

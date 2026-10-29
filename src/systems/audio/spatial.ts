import type { Vec3 } from '@core/types';

/** Metres either side of the heir at which a sound reaches full `MAX_PAN`. */
export const PAN_RANGE = 10;
/** Never pan hard: a smash at the room's edge still reaches both ears. */
export const MAX_PAN = 0.6;

/**
 * Stereo pan for a sound at `at` heard by the heir at `listener`. The camera
 * looks down -z from the south, so screen right is world +x. Centred when
 * either position is unknown.
 */
export function panFor(at: Vec3 | undefined, listener: Vec3 | null | undefined): number {
	if (!at || !listener) return 0;
	const p = (at.x - listener.x) / PAN_RANGE;
	return Math.max(-1, Math.min(1, p)) * MAX_PAN;
}

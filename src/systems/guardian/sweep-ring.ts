import type { Object3D } from 'three';

/** The heir's body, which a sweep only has to touch: the ring closes on where standing is safe. */
const HEIR_RADIUS = 0.45;
/** How much wider than that it starts, metres. */
const OPENS = 1.6;

/**
 * Lay a flat ring where a sweep will land, `tell` (0..1) through its wind-up. The blow is a circle
 * ahead of the body, so a ring round the feet would leave the heir standing outside it and still hit (#610).
 */
export function placeSweepRing(ring: Object3D, sweep: { reach: number; hitRadius: number }, tell: number): void {
	ring.position.z = sweep.reach;
	ring.scale.setScalar(sweep.hitRadius + HEIR_RADIUS + (1 - tell) * OPENS);
}

import type { SpellMods } from '@core/types';

/** Ember bolt flight. Metres and seconds; damage, radius and cooldown come from `HeirMods.spell`. */
export const BOLT = {
	speed: 14,
	/** Fizzles after this far without touching anything. */
	range: 9,
	/** Flight height: chest-high, over gaps and low rubble. */
	height: 0.7,
	/** Contact radius of the bolt itself; the burst uses the spell's radius. */
	radius: 0.25,
	knockback: 6,
	/** Starts this far in front of the heir, so it doesn't burst on what they stand against. */
	muzzle: 0.5,
} as const;

export interface Bolt {
	id: string;
	spell: SpellMods;
	x: number;
	z: number;
	dx: number;
	dz: number;
	travelled: number;
}

export type BoltStep = { kind: 'flying' } | { kind: 'burst'; x: number; z: number; wall: boolean } | { kind: 'fizzled' };

/**
 * Move a bolt one step. `wallAt` returns the distance to the first wall along
 * the move, or null; `touches` says whether the bolt overlaps a target. Pure,
 * so the system and the tests share it.
 */
export function stepBolt(
	bolt: Bolt,
	dt: number,
	wallAt: (x: number, z: number, dx: number, dz: number, distance: number) => number | null,
	touches: (x: number, z: number, r: number) => boolean,
): BoltStep {
	const distance = Math.min(BOLT.speed * dt, BOLT.range - bolt.travelled);
	const wall = wallAt(bolt.x, bolt.z, bolt.dx, bolt.dz, distance);
	const moved = wall === null ? distance : Math.max(0, wall - BOLT.radius);
	bolt.x += bolt.dx * moved;
	bolt.z += bolt.dz * moved;
	bolt.travelled += moved;
	if (touches(bolt.x, bolt.z, BOLT.radius)) return { kind: 'burst', x: bolt.x, z: bolt.z, wall: false };
	if (wall !== null) return { kind: 'burst', x: bolt.x, z: bolt.z, wall: true };
	if (bolt.travelled >= BOLT.range - 1e-6) return { kind: 'fizzled' };
	return { kind: 'flying' };
}

/** Whether a cast at `nowMs` fires, given the last one that did. */
export function canCast(nowMs: number, lastCastMs: number | null, cooldownMs: number): boolean {
	return lastCastMs === null || nowMs - lastCastMs >= cooldownMs - 1e-6;
}

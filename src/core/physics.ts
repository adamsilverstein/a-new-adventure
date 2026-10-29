import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Rapier world. Y is up, metres. Core steps it once per fixed step, after all
 * systems update. Collision groups are shared so systems agree on filtering.
 */
export async function createPhysics(): Promise<{ rapier: typeof RAPIER; world: RAPIER.World }> {
	await RAPIER.init();
	const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
	return { rapier: RAPIER, world };
}

/** Membership bits for `collisionGroups`. Combine with `groups(member, filter)`. */
export const Layer = {
	static: 1 << 0,
	player: 1 << 1,
	enemy: 1 << 2,
	breakable: 1 << 3,
	pickup: 1 << 4,
	debris: 1 << 5,
	projectile: 1 << 6,
	sensor: 1 << 7,
} as const;

/** Rapier's packed collision-groups value: 16 membership bits, 16 filter bits. */
export const groups = (member: number, filter: number): number => ((member & 0xffff) << 16) | (filter & 0xffff);

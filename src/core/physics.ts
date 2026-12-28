import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Rapier world. Y is up, metres. Core steps it once per fixed step, after all
 * systems update. Collision groups are shared so systems agree on filtering.
 */
export async function createPhysics(): Promise<{ rapier: typeof RAPIER; world: RAPIER.World }> {
	await RAPIER.init();
	rehearse();
	const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
	return { rapier: RAPIER, world };
}

/**
 * A few boxes fall on a floor in a world of their own, thrown away after. The browser compiles each part of Rapier
 * the first time it runs, and nothing but splinters falls or tumbles here: the first thing smashed, or an ambush's
 * doors, held a frame up for all of it.
 */
function rehearse(): void {
	const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
	world.timestep = 1 / 60;
	world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.5, 5));
	for (let i = 0; i < 6; i++) {
		const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i * 0.15, 0.6 + i * 0.1, 0).setAngvel({ x: 9, y: 5, z: -7 }));
		world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 0.07, 0.1).setRestitution(0.35).setFriction(0.9), body);
	}
	for (let i = 0; i < 20; i++) world.step();
	world.free();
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

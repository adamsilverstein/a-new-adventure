import type { SpawnDef } from '../world/rooms';

/** Single-body kinds enemies/ builds. guardian/ owns `guardian`; `swarm` is a group, tuned in swarm.ts. */
export type EnemyKind = Exclude<SpawnDef['kind'], 'swarm' | 'guardian'>;

/**
 * Per-kind numbers. Times in seconds, distances in metres, speeds in m/s.
 * Telegraphs are long enough to react to at 1x speed (~250 ms human reaction
 * plus a dash), which is the whole point of the red tell flash.
 */
export interface EnemyTuning {
	health: number;
	radius: number;
	speed: number;
	/** Starts reacting to the heir inside this distance. */
	aggro: number;
	/** Wind-up before an attack, shown as the red tell. */
	telegraph: number;
	/** Vulnerable pause after an attack. */
	recover: number;
	/** Stunned time after taking a hit; cancels a wind-up. */
	stagger: number;
	damage: number;
	knockback: number;
	melee?: {
		/** Starts the wind-up inside this distance. */
		range: number;
		lungeSpeed: number;
		lungeTime: number;
		/** Hit circle radius, centred just ahead of the body. */
		hitRadius: number;
	};
	ranged?: {
		/** Tries to keep the heir between these distances. */
		near: number;
		far: number;
		/** Time between shots. The first shot comes after half of it. */
		cooldown: number;
		projectileSpeed: number;
		projectileRadius: number;
		/** Seconds before a projectile fizzles. */
		projectileLife: number;
	};
}

export const TUNING: Record<EnemyKind, EnemyTuning> = {
	rusher: {
		health: 3,
		radius: 0.5,
		speed: 3.4,
		aggro: 9,
		telegraph: 0.55,
		recover: 0.8,
		stagger: 0.35,
		damage: 1,
		knockback: 9,
		melee: { range: 2.4, lungeSpeed: 11, lungeTime: 0.22, hitRadius: 0.9 },
	},
	'weak-rusher': {
		health: 1,
		radius: 0.45,
		speed: 2.2,
		aggro: 7,
		telegraph: 0.8,
		recover: 1.2,
		stagger: 0.5,
		damage: 1,
		knockback: 6,
		melee: { range: 2, lungeSpeed: 8, lungeTime: 0.22, hitRadius: 0.8 },
	},
	caster: {
		health: 2,
		radius: 0.45,
		speed: 2.4,
		aggro: 12,
		telegraph: 0.6,
		recover: 0.35,
		stagger: 0.4,
		damage: 1,
		knockback: 6,
		ranged: { near: 5, far: 8, cooldown: 2.4, projectileSpeed: 6.5, projectileRadius: 0.3, projectileLife: 3 },
	},
};

/** Seconds an enemy fades in for after spawning, harmless, so room entry is never a cheap hit. */
export const SPAWN_GRACE = 0.7;

/**
 * The first room through each village exit (#213): its enemies stay put for `seconds` after the heir
 * walks in (spawn fade included), so a heir who stops to look isn't charged. Walking within `wake`
 * metres, or landing a hit, ends it early.
 */
export const HOME_EXIT_CALM = { seconds: 3, wake: 4 } as const;

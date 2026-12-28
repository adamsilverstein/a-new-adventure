import type { SpawnDef } from '../world/rooms';
import type { RoomArea } from '@core/types';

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
	/**
	 * After a stagger it shrugs hits off for this long: they cost it health, but don't cancel its
	 * wind-up or shove it. The clock stops while it attacks, and a finished attack ends it early.
	 * At 0 it never shrugs: every hit staggers it afresh.
	 */
	steady: number;
	damage: number;
	knockback: number;
	/** Radians a second it can turn, so it can be got behind. Without it, it always faces the heir. */
	turn?: number;
	/** Wears armour until a dash strike knocks it off, then hauls it back on (see armour.ts). */
	armour?: {
		/** Share of a hit that gets through. */
		chip: number;
		/** Longest it stays off. */
		open: number;
		/** Damage taken while it is off that sends it back under early, so no heir finishes it in one opening. */
		nerve: number;
		/** Time to haul it back on once it has had enough. */
		close: number;
	};
	melee?: {
		/** Starts the wind-up inside this distance. */
		range: number;
		/** The same while it is steady: from just outside a swing's reach (2.35 m, a finisher's 2.65 m), still inside its lunge's. */
		answerRange: number;
		lungeSpeed: number;
		lungeTime: number;
		/** Hit circle radius, centred `ahead` of the body: 0.8 of its radius unless given. */
		hitRadius: number;
		ahead?: number;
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
		steady: 1.5,
		damage: 1,
		knockback: 9,
		melee: { range: 2.4, answerRange: 2.9, lungeSpeed: 11, lungeTime: 0.22, hitRadius: 0.9 },
	},
	'weak-rusher': {
		health: 1,
		radius: 0.45,
		speed: 2.2,
		aggro: 7,
		telegraph: 0.8,
		recover: 1.2,
		stagger: 0.5,
		steady: 1.5,
		damage: 1,
		knockback: 6,
		melee: { range: 2, answerRange: 2, lungeSpeed: 8, lungeTime: 0.22, hitRadius: 0.8 },
	},
	/**
	 * Set by simulated fights (tests/tank.test.ts): an heir who only mashes loses all three hearts first, one who
	 * mashes dash strikes too pays for one slam, and one who dodges and strikes pays nothing.
	 */
	tank: {
		health: 20,
		radius: 0.85,
		speed: 1.7,
		// Short, so an heir at the door sees a wreck with a lamp on it before they see what it is.
		aggro: 7,
		telegraph: 0.95,
		recover: 1.2,
		stagger: 0,
		steady: 2,
		// Two mistakes must leave a new heir standing (#611).
		damage: 1,
		knockback: 13,
		turn: 3,
		armour: { chip: 0.25, open: 2.4, nerve: 6, close: 0.25 },
		melee: { range: 2.3, answerRange: 2.9, lungeSpeed: 3, lungeTime: 0.2, hitRadius: 1.5, ahead: 1 },
	},
	caster: {
		health: 2,
		radius: 0.45,
		speed: 2.4,
		aggro: 12,
		telegraph: 0.6,
		recover: 0.35,
		stagger: 0.4,
		steady: 1.5,
		damage: 1,
		knockback: 6,
		ranged: { near: 5, far: 8, cooldown: 2.4, projectileSpeed: 6.5, projectileRadius: 0.3, projectileLife: 3 },
	},
};

/** Seconds an enemy fades in for after spawning, harmless, so room entry is never a cheap hit. */
export const SPAWN_GRACE = 0.7;

/**
 * The first room through each village exit (#213), and the one a closed tab comes back to (#830): its enemies stay put for `seconds` after the heir
 * walks in (spawn fade included), so a heir who stops to look isn't charged. Walking within `wake`
 * metres, or landing a hit, ends it early.
 */
export const HOME_EXIT_CALM = { seconds: 3, wake: 4 } as const;

/** Per-area changes to the base numbers (D19: each region is harder than the last). */
export interface AreaTuning {
	/** Added to `health`, per kind. */
	health?: Partial<Record<EnemyKind, number>>;
	/** Multiplies `recover`, per kind. */
	recover?: Partial<Record<EnemyKind, number>>;
	/** Replaces `steady` for every kind here; swarms keep `SWARM.steady`. */
	steady?: number;
	/** Swarm size when a spawn has no `count`. */
	swarmCount?: number;
}

/**
 * The village: nobody shrugs hits off. Nothing heals on the road north, and with the shrug its two rushers
 * would cost a new heir who swings slowly and never dodges all three hearts.
 *
 * The river: rushers take one more hit and recover 10% sooner, midge swarms are seven strong.
 * Casters get one more hit too, so a deflected bolt (2 damage) staggers a caster rather than killing it.
 */
export const AREA_TUNING: Record<RoomArea, AreaTuning> = {
	village: { steady: 0 },
	forest: {},
	river: { health: { rusher: 1, caster: 1 }, recover: { rusher: 0.9 }, swarmCount: 7 },
	castle: {},
};

/** One kind's numbers in an area. Unknown or missing areas get the base numbers. */
export function tuningFor(kind: EnemyKind, area: RoomArea | undefined): EnemyTuning {
	const base = TUNING[kind];
	const a = area ? AREA_TUNING[area] : undefined;
	if (!a) return base;
	return { ...base, health: base.health + (a.health?.[kind] ?? 0), recover: base.recover * (a.recover?.[kind] ?? 1), steady: a.steady ?? base.steady };
}

/** Swarm size for a spawn: its own `count`, else the area's, else swarm.ts's default. */
export function swarmCountFor(count: number | undefined, area: RoomArea | undefined): number | undefined {
	return count ?? (area ? AREA_TUNING[area]?.swarmCount : undefined);
}

/**
 * Deflect (W1-07): a swing that meets a caster's bolt within `windowMs` of the bolt reaching the heir
 * (plus `HeirMods.deflectWindowMs`) sends it back. Earlier or off-line, the swing only swats it.
 */
export const DEFLECT = {
	windowMs: 180,
	damage: 2,
	knockback: 8,
	/** Returned bolts fly this much faster than they came. */
	speedScale: 1.6,
	life: 3,
	/** A remembered swing counts for a late bolt only if the bolt comes from in front: cosine against the swing. */
	facing: 0,
} as const;

/**
 * Seconds before a room's `index`-th perched caster first winds up. Odd ones wait a half cooldown more,
 * so a crossfire pair fires in turn and the heir has to turn between them.
 */
export function perchedFirstShot(index: number): number {
	const cooldown = TUNING.caster.ranged!.cooldown;
	return cooldown * (index % 2 === 0 ? 0.5 : 1);
}

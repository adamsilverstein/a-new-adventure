/** Loot feel and economy constants. Tune here; everything else reads them. */

/** Coin denominations, largest first. A drop is split into these. */
export const DENOMINATIONS = [50, 10, 5, 1] as const;
/** Most coins one drop spawns; bigger values use bigger coins. */
export const MAX_COINS_PER_DROP = 14;

/** Coins for a breakable whose prop has no `loot` value. */
export const DEFAULT_BREAKABLE_LOOT = 1;
/** Coins per enemy kind. A swarm critter pays 1, so a full swarm of 6-8 is about a rusher or two. The forest guardian drops none: sparing or slaying it is a choice, not a payout. */
export const ENEMY_LOOT: Record<string, number> = { 'weak-rusher': 2, rusher: 4, caster: 5, tank: 12, swarm: 1, 'old-stag': 0, fawn: 0 };
export const DEFAULT_ENEMY_LOOT = 3;
/** Share of that an enemy rising danger added (#569) pays, rounded down, so a dangerous kingdom isn't also a rich one: a run brings home under 25% more. */
export const ADDED_ENEMY_SHARE = 0.5;

/** Coins an enemy drops. */
export function enemyLoot(kind: string, added: boolean): number {
	const full = ENEMY_LOOT[kind] ?? DEFAULT_ENEMY_LOOT;
	return added ? Math.floor(full * ADDED_ENEMY_SHARE) : full;
}
/** Coins for a chest whose prop has no `loot` value. Inherited chests drop none (generation/ fills them). */
export const CHEST_LOOT = { normal: 12, hidden: 25 } as const;

/** Spray: initial speeds in m/s. Horizontal is biased along the hit direction. */
export const SPRAY = {
	spawnHeight: 0.6,
	horizontal: [1.6, 3.6] as [number, number],
	up: [4.5, 7] as [number, number],
	/** 0 = uniform ring, 1 = all along the hit direction. */
	bias: 0.45,
	radius: 0.13,
	restitution: 0.45,
	friction: 0.9,
};

/** Magnet: loose coins this close to the heir fly to them once they've settled a moment. */
export const MAGNET = {
	radius: 3.2,
	/** Seconds a sprayed coin bounces before the magnet may take it, so the spray reads. */
	settle: 0.32,
	startSpeed: 4,
	accel: 45,
	maxSpeed: 22,
	/** Distance from the heir's body centre at which a pulled coin is collected. */
	pickup: 0.45,
	/** Body centre height above the heir's feet. */
	bodyHeight: 0.85,
};

/** A loose coin that falls below this (into a pit) flies to the heir instead. */
export const LOST_BELOW_Y = -1.5;

/**
 * Getting hit spills part of the pouch as loose coins that can be won back:
 * the fatter the pouch, the more a hit costs. Set `fraction` to 0 to disable.
 * `cueSeconds`: how long the "grab them" line over the heir stays up.
 */
export const SPILL = { fraction: 0.15, min: 1, max: 12, settle: 1.1, speedScale: 1.3, cueSeconds: 2.4 };

/** Relics: at most this many wait in the kingdom; the oldest is lost when a new one drops. */
export const MAX_RELICS = 3;
/** The next heir recovers a relic by walking within this distance of it. Kept in core, where story/ reads it too. */
export { RELIC_RECOVER_RADIUS } from '@core/kingdom';

export const BANK_RADIUS = 1.8;
/** Round the ladder, short of where the heir starts, so a run never opens on the prompt. */
export const GIVE_RADIUS = 1.2;
/** Coins drawn flying into the bank, at most. */
export const BANK_STREAM_MAX = 24;

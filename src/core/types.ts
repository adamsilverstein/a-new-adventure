/**
 * Plain, JSON-serialisable value types shared by events, saves and telemetry.
 * Keep THREE types out of events so payloads can be logged and exported as-is.
 */

export interface Vec2 {
	x: number;
	z: number;
}

export interface Vec3 {
	x: number;
	y: number;
	z: number;
}

/** Stable id of a room definition, e.g. `village`, `pot-corridor`. */
export type RoomId = string;

/** Id of one authored state of a room, e.g. `base`, `collapsed`, `flooded`. */
export type RoomStateId = string;

/** Which side of combat an entity is on. Neutral things (pots) are hit by the player only. */
export type Team = 'player' | 'enemy' | 'neutral';

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

/**
 * The deed behind a room change. M2's five run strongest first, and `time` means nobody
 * touched it. M3a adds a guardian's outcome in its room (`spared`, `slain`, `paid`) and
 * the river's own turn (`flood`, D37).
 */
export type ChangeReason = 'died' | 'smashed' | 'fought' | 'visited' | 'time' | 'spared' | 'slain' | 'paid' | 'flood';

/** Which part of the kingdom a room belongs to. */
export type RoomArea = 'village' | 'forest' | 'river' | 'castle';

export type HeirAge = 'young' | 'adult' | 'old';

/** Parameters for src/art's heir builder. `params` keys are defined by src/art (hair, beard, build...). */
export interface HeirLook {
	seed: number;
	age: HeirAge;
	params: Record<string, number>;
}

/** Where a magic item came from. */
export type ItemSource = 'inherited-chest' | 'chest' | 'shrine' | 'stash' | 'relic' | 'gift';

/** How a guardian greets the heir, from what earlier heirs did to it. */
export type GuardianDisposition = 'wary' | 'hostile' | 'friendly';

/** How an encounter ended: spared when it yielded, slain, passed (a friendly guardian let the heir by), or paid (the troll's toll). */
export type GuardianOutcome = 'spared' | 'slain' | 'passed' | 'paid';

/** A spell the heir can cast. Ids and numbers come from magic/'s catalogue. */
export interface SpellMods {
	id: string;
	damage: number;
	radius: number;
	cooldownMs: number;
	/** Extra targets a bolt skips on to (the skipping stone). Absent means none. */
	bounces?: number;
}

/** Combined bonuses from the family's items. Multipliers are 1 and bonuses 0 with no items. Written by magic/. */
export interface HeirMods {
	/** Added to every swing. */
	attackDamage: number;
	/** Multiplier on finisher and dash-strike radius. */
	smashRadius: number;
	/** Added to finisher and dash strike. */
	smashDamage: number;
	/** Multiplier. */
	dashDistance: number;
	/** Multiplier on loot/'s coin magnet. */
	magnetRadius: number;
	/** Added to the base 3. May be fractional (half hearts). */
	maxHearts: number;
	spell: SpellMods | null;
	/** Dashes before the cooldown, added to the base 1. */
	dashCharges: number;
	/** Milliseconds added to the base 180 ms window for deflecting a bolt. */
	deflectWindowMs: number;
	/** Multiplier on coins from a recovered relic. */
	relicBonus: number;
	/** Metres within which hidden chests and prizes glint through walls; 0 is off. */
	revealRadius: number;
	/** Hearts back when a room's enemies are all down. */
	healOnClear: number;
	/** Item ids with a visible effect on the heir, e.g. the ancestor blade's glow. */
	glow: string[];
}

/** HeirMods with no items: what systems use until the first `magic:changed`. A fresh object each call. */
export const noMods = (): HeirMods => ({
	attackDamage: 0,
	smashRadius: 1,
	smashDamage: 0,
	dashDistance: 1,
	magnetRadius: 1,
	maxHearts: 0,
	spell: null,
	dashCharges: 0,
	deflectWindowMs: 0,
	relicBonus: 1,
	revealRadius: 0,
	healOnClear: 0,
	glow: [],
});

/** Base dashes before the cooldown (player/'s M2 dash). */
export const BASE_DASH_CHARGES = 1;
/** Recharge shortened per copy's worth of `dashCharges` past the first. */
export const DASH_RECHARGE_PER_EXTRA = 0.2;

/** Dashes before the cooldown: the kingfisher feather adds one, however many copies the family has. */
export function dashChargeCount(mods: Pick<HeirMods, 'dashCharges'>): number {
	return BASE_DASH_CHARGES + Math.min(1, Math.floor(mods.dashCharges + 1e-9));
}

/** Multiplier on the dash recharge: later feathers shorten it, down to 0.7 at the stacking limit. */
export function dashRechargeScale(mods: Pick<HeirMods, 'dashCharges'>): number {
	return 1 - DASH_RECHARGE_PER_EXTRA * Math.max(0, mods.dashCharges - 1);
}

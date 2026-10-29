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

/** Strongest deed behind a room change, strongest first. `time` means nobody touched it. */
export type ChangeReason = 'died' | 'smashed' | 'fought' | 'visited' | 'time';

export type HeirAge = 'young' | 'adult' | 'old';

/** Parameters for src/art's heir builder. `params` keys are defined by src/art (hair, beard, build...). */
export interface HeirLook {
	seed: number;
	age: HeirAge;
	params: Record<string, number>;
}

/** Where a magic item came from. */
export type ItemSource = 'inherited-chest' | 'chest' | 'shrine' | 'stash' | 'relic';

/** How a guardian greets the heir, from what earlier heirs did to it. */
export type GuardianDisposition = 'wary' | 'hostile' | 'friendly';

/** How an encounter ended: spared when it yielded, slain, or passed (a friendly guardian let the heir by). */
export type GuardianOutcome = 'spared' | 'slain' | 'passed';

/** A spell the heir can cast. Ids and numbers come from magic/'s catalogue. */
export interface SpellMods {
	id: string;
	damage: number;
	radius: number;
	cooldownMs: number;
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
	glow: [],
});

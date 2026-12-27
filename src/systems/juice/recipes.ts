import type { MarkKind } from '@art/strokes';
import type { Scuff } from '@core/kingdom';

/** Cues juice/ asks audio/ for (`fx:sound`). Each must exist in systems/audio/cues.ts. */
export type SoundId =
	| 'smash-pot'
	| 'smash-crate'
	| 'smash-stone'
	| 'smash-bramble'
	| 'smash-log'
	| 'crunch'
	| 'boom'
	| 'thud'
	| 'hit'
	| 'whoosh'
	| 'hurt'
	| 'jingle'
	| 'sparkle';

/** Debris palettes. Unknown breakable kinds fall back to `pot`. */
export type DebrisMaterial = 'pot' | 'crate' | 'stone' | 'bone';

/**
 * One reaction, the layers of the juice stack (05-feel-art-audio.md): hit-stop,
 * shake, debris, sparks, sound, rumble, a persistent mark. Every field is optional.
 */
export interface Recipe {
	hitStop?: number;
	/** The pause is never trimmed by the budget. */
	sure?: true;
	/** Shake trauma added, 0-1. */
	shake?: number;
	/** Metres the view jolts along the blow. It holds through the hit-stop, then springs back. */
	kick?: number;
	/** The drawn mark at the point of contact. */
	mark?: { kind: MarkKind; scale: number };
	debris?: { count: number; speed: number; material?: DebrisMaterial };
	sparks?: { kind: SparkKind; count: number };
	sound?: SoundId;
	rumble?: { strong: number; weak: number; durationMs: number };
	/** Brief point-light pop at the impact. */
	flash?: number;
	scuff?: { kind: Scuff['kind']; r: number };
}

export type SparkKind = 'dust' | 'earth' | 'hit' | 'gold' | 'pickup' | 'blood';

/**
 * Tuning lives here so feel passes touch one file. Hit-stop, kick and mark are one scale of weight, in
 * this order: shrugged, hit, heavy hit, kill, armour knocked off, with the heir hurt as heavy as a kill. Hit-stop is in
 * fixed frames before the pause budget (pause.ts) trims a flurry.
 */
export const RECIPES = {
	smash: {
		hitStop: 3,
		shake: 0.32,
		debris: { count: 9, speed: 6 },
		sparks: { kind: 'dust', count: 10 },
		/** Overridden per prop kind by `smashSoundFor`. */
		sound: 'smash-pot',
		rumble: { strong: 0.3, weak: 0.6, durationMs: 90 },
		flash: 1.6,
		scuff: { kind: 'scuff', r: 0.4 },
	},
	wall: {
		hitStop: 5,
		shake: 0.6,
		debris: { count: 16, speed: 7, material: 'stone' },
		sparks: { kind: 'dust', count: 24 },
		sound: 'boom',
		rumble: { strong: 0.8, weak: 0.8, durationMs: 260 },
		flash: 2,
		scuff: { kind: 'crack', r: 1.2 },
	},
	/** A breakable hit that doesn't break it yet. */
	chip: {
		hitStop: 2,
		shake: 0.14,
		sparks: { kind: 'dust', count: 6 },
		sound: 'thud',
		rumble: { strong: 0.2, weak: 0.4, durationMs: 60 },
		flash: 0.8,
	},
	enemyHit: {
		hitStop: 3,
		shake: 0.1,
		kick: 0.09,
		mark: { kind: 'hit', scale: 1 },
		sparks: { kind: 'hit', count: 9 },
		sound: 'hit',
		rumble: { strong: 0.35, weak: 0.5, durationMs: 80 },
		flash: 0.5,
	},
	/** A finisher or a dash strike: the same blow drawn bigger and held longer. */
	enemyHitHeavy: {
		hitStop: 5,
		shake: 0.2,
		kick: 0.18,
		mark: { kind: 'heavy', scale: 1 },
		sparks: { kind: 'hit', count: 16 },
		sound: 'hit',
		rumble: { strong: 0.55, weak: 0.6, durationMs: 110 },
		flash: 0.8,
	},
	/** A tank's armour knocked off: the biggest blow the heir lands. The splintering sound and the flying boat are enemies/'. */
	armourBroken: {
		hitStop: 9,
		sure: true,
		shake: 0.5,
		kick: 0.32,
		mark: { kind: 'break', scale: 1 },
		debris: { count: 10, speed: 7, material: 'crate' },
		sparks: { kind: 'hit', count: 26 },
		sound: 'hit',
		rumble: { strong: 0.9, weak: 0.8, durationMs: 240 },
		flash: 1.2,
	},
	/** A hit an enemy shrugged off: dull and dusty where a hit that staggers is bright, so the two read apart. */
	shrugged: {
		hitStop: 2,
		kick: 0.03,
		mark: { kind: 'shrug', scale: 1 },
		sparks: { kind: 'dust', count: 3 },
		sound: 'thud',
		rumble: { strong: 0.2, weak: 0.4, durationMs: 60 },
	},
	/** The family shield turned a blow (#589): the shrug's dull mark, and chips off the boards. combat/ adds the pause, the dust and the thud. */
	blocked: {
		kick: 0.05,
		mark: { kind: 'shrug', scale: 1.15 },
		debris: { count: 5, speed: 3, material: 'crate' },
		rumble: { strong: 0.3, weak: 0.5, durationMs: 80 },
	},
	enemyDied: {
		hitStop: 6,
		shake: 0.28,
		kick: 0.22,
		mark: { kind: 'kill', scale: 1 },
		debris: { count: 7, speed: 5, material: 'bone' },
		sparks: { kind: 'hit', count: 14 },
		sound: 'crunch',
		rumble: { strong: 0.6, weak: 0.6, durationMs: 150 },
		flash: 1,
		scuff: { kind: 'scuff', r: 0.7 },
	},
	/** A swarm critter popping: pot-sized, no scuff, so a dash through a swarm doesn't stack full deaths. */
	swarmDied: {
		hitStop: 2,
		shake: 0.12,
		mark: { kind: 'pop', scale: 1 },
		debris: { count: 3, speed: 5, material: 'bone' },
		sparks: { kind: 'hit', count: 5 },
		sound: 'crunch',
		rumble: { strong: 0.25, weak: 0.4, durationMs: 70 },
		flash: 0.4,
	},
	playerDamaged: {
		hitStop: 6,
		shake: 0.36,
		kick: 0.24,
		mark: { kind: 'hurt', scale: 1 },
		sparks: { kind: 'blood', count: 10 },
		sound: 'hurt',
		rumble: { strong: 0.9, weak: 0.7, durationMs: 220 },
	},
	playerDied: {
		hitStop: 10,
		shake: 0.6,
		kick: 0.3,
		mark: { kind: 'hurt', scale: 1.4 },
		sparks: { kind: 'blood', count: 18 },
		sound: 'hurt',
		rumble: { strong: 1, weak: 1, durationMs: 400 },
		scuff: { kind: 'scuff', r: 1 },
	},
	dash: {
		sparks: { kind: 'dust', count: 7 },
		sound: 'whoosh',
		rumble: { strong: 0, weak: 0.25, durationMs: 60 },
	},
	/** An Ember bolt bursting: fire sparks and a scorch the kingdom keeps (the brief's burn persistence). */
	ember: {
		hitStop: 2,
		shake: 0.18,
		sparks: { kind: 'hit', count: 12 },
		sound: 'boom',
		rumble: { strong: 0.2, weak: 0.5, durationMs: 90 },
		flash: 2,
		scuff: { kind: 'scorch', r: 0.6 },
	},
	/** Where a beaten enemy goes: dust and nothing else, the blow has had its say. */
	puff: { sparks: { kind: 'dust', count: 9 } },
	/** A footfall at full stride (#640): several a second, so small and the colour of the ground. */
	kick: { sparks: { kind: 'earth', count: 4 } },
	land: { shake: 0.15, sparks: { kind: 'dust', count: 8 }, sound: 'thud' },
	lootDropped: { sparks: { kind: 'gold', count: 10 }, sound: 'sparkle' },
	lootPicked: { sparks: { kind: 'pickup', count: 6 }, sound: 'jingle', flash: 0.6 },
} satisfies Record<string, Recipe>;

export type RecipeId = keyof typeof RECIPES;

/** `fx:impact` kinds map onto the same recipes, scaled by strength. */
export const IMPACT_RECIPE: Record<'hit' | 'smash' | 'dash' | 'land' | 'death', RecipeId> = {
	hit: 'enemyHit',
	smash: 'smash',
	dash: 'dash',
	land: 'land',
	death: 'enemyDied',
};

/** Damage from which a hit counts as heavy: a finisher, a dash strike, a returned bolt. */
export const HEAVY_DAMAGE = 2;

/** Breakable subkind to debris palette. */
export function debrisMaterialFor(kind: string): DebrisMaterial {
	// A runaway drops the chest it carries.
	if (kind.includes('crate') || kind.includes('barrel') || kind === 'runaway') return 'crate';
	if (kind.includes('wall') || kind.includes('stone')) return 'stone';
	return 'pot';
}

/** The smash cue for a breakable kind: each material answers in its own voice. */
export function smashSoundFor(kind: string): SoundId {
	if (kind.includes('bramble')) return 'smash-bramble';
	if (kind.includes('log')) return 'smash-log';
	if (kind.includes('wall')) return 'boom';
	const material = debrisMaterialFor(kind);
	return material === 'crate' ? 'smash-crate' : material === 'stone' ? 'smash-stone' : 'smash-pot';
}

/** Scuffs kept per room, oldest dropped first, so the save stays small. */
export const MAX_SCUFFS_PER_ROOM = 30;

/** Shake offset in metres at full trauma, before the settings multiplier. */
export const MAX_SHAKE = 0.35;

/** prefers-reduced-motion scales shake by this (the screenShake setting still applies on top). */
export const REDUCED_MOTION_SHAKE = 0.4;

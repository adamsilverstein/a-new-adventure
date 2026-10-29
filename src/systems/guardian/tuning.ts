/** The two shapes the forest guardian takes: the Old Stag, or its fawn once the stag has been slain. */
export type GuardianForm = 'old-stag' | 'fawn';

/**
 * Per-form numbers. Seconds, metres, metres per second. The stag is a slow,
 * heavy read: long tells, a straight charge that dazes it if it hits a tree.
 * The fawn is warier and harder: it keeps its distance, tells faster and
 * chains charges, but it still telegraphs every attack.
 */
export interface FormTuning {
	health: number;
	radius: number;
	/** Walking speed while it circles the heir. */
	speed: number;
	/** Distance it likes to hold from the heir while circling. */
	holdDistance: number;
	/** Seconds between attacks while circling. The first comes after `intro`. */
	cooldown: number;
	/** Standing still after the encounter starts, so the heir can see it before it moves. */
	intro: number;
	charge: {
		/** Wind-up; the aim tracks the heir for the first `trackShare` of it, then locks. */
		telegraph: number;
		trackShare: number;
		speed: number;
		/** Longest charge before it skids to a stop. */
		time: number;
		/** Charges in a row before it recovers. Later ones tell for `chainTell` of the wind-up. */
		chain: number;
		chainTell: number;
		hitRadius: number;
	};
	sweep: {
		/** Starts an antler sweep instead of a charge when the heir is this close. */
		range: number;
		telegraph: number;
		hitRadius: number;
		/** Hit circle centre ahead of the body. */
		reach: number;
	};
	/** Vulnerable pause after an attack. */
	recover: number;
	/** Stunned after a charge into a tree or the glade's edge: the big opening. */
	dazed: number;
	/** Damage it absorbs before a hit staggers it. Dash strikes count double. */
	poise: number;
	stagger: number;
	damage: number;
	knockback: number;
	/** Share of incoming knockback it actually moves: it is heavy. */
	knockScale: number;
}

export const FORMS: Record<GuardianForm, FormTuning> = {
	'old-stag': {
		health: 24,
		radius: 0.95,
		speed: 2.6,
		holdDistance: 6,
		cooldown: 1.6,
		intro: 1.4,
		charge: { telegraph: 0.9, trackShare: 0.7, speed: 13, time: 1.1, chain: 1, chainTell: 0.6, hitRadius: 1.1 },
		sweep: { range: 3.2, telegraph: 0.6, hitRadius: 1.7, reach: 1.1 },
		recover: 0.8,
		dazed: 1.6,
		poise: 5,
		stagger: 0.45,
		damage: 1,
		knockback: 12,
		knockScale: 0.15,
	},
	fawn: {
		health: 20,
		radius: 0.7,
		speed: 4,
		holdDistance: 8,
		cooldown: 1.1,
		intro: 1,
		charge: { telegraph: 0.65, trackShare: 0.75, speed: 15, time: 0.85, chain: 2, chainTell: 0.7, hitRadius: 0.9 },
		sweep: { range: 2.6, telegraph: 0.5, hitRadius: 1.4, reach: 0.9 },
		recover: 0.55,
		dazed: 1.1,
		poise: 4,
		stagger: 0.35,
		damage: 1,
		knockback: 11,
		knockScale: 0.3,
	},
};

/** Kneels (yields) once its health is at or below this share of the maximum. */
export const YIELD_SHARE = 0.2;
/** Seconds after kneeling when nothing can hurt it, so a combo's follow-through never slays it by accident. */
export const KNEEL_GRACE = 0.8;
/** Where a friendly guardian steps aside to (room-local), west of the north lane, so the way to the seal is clear. */
export const REST_SPOT = { x: -5, z: -3 } as const;

/** Which guardian keeps which seal: seal id (the seal-stone prop id) to guardian id (its spawn id). */
export const SEAL_KEEPERS: Record<string, string> = {
	'seal-stone': 'old-stag',
};

/** The two shapes the forest guardian takes: the Old Stag, or its fawn once the stag has been slain. */
export type StagForm = 'old-stag' | 'fawn';
/** Every guardian form. The form is the damageable's subkind and names its string key (`guardian.<form>`). */
export type GuardianForm = StagForm | 'troll';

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
		/** Hearts a sweep costs: less than a charge, it mostly shoves a crowding heir back. */
		damage: number;
	};
	/** Vulnerable pause after an attack. */
	recover: number;
	/**
	 * Longer pause after a charge, hit or miss: it skids, blows and turns. A heir
	 * knocked down gets back up and gets a turn; a heir who side-stepped gets a
	 * bigger one. Keeps a non-dodger alive to the kneel (QA H3).
	 */
	chargeRecover: number;
	/** Extra pause after a charge that missed: side-stepping it is rewarded with a longer opening. */
	missRecover: number;
	/** Stunned after a charge into a tree or the glade's edge: the big opening. */
	dazed: number;
	/** Damage it absorbs before a hit staggers it. Dash strikes count double. */
	poise: number;
	stagger: number;
	/**
	 * Most damage a hit does outside an opening (dazed, recovering), whatever the
	 * weapon: antlers and hide turn the blow. The fight is won by punishing its
	 * mistakes, not by standing in front of it (QA H3).
	 */
	guard: number;
	/** After a stagger it bounds back this far (seconds at `speed`), then charges. Neither can be staggered. */
	retreat: { time: number; speed: number };
	damage: number;
	knockback: number;
	/** Share of incoming knockback it actually moves: it is heavy. */
	knockScale: number;
	/** Its second half (hunt.ts): once, it breaks off and charges out of the trees. */
	hunt?: HuntTuning;
}

export interface HuntTuning {
	/** Share of its health it breaks off at. The blow that takes it there takes no more. */
	at: number;
	/** Or, up to this share, with a stagger: it goes into the trees instead of bounding back to charge. */
	early: number;
	/** Speed of the bound into the trees. */
	boundSpeed: number;
	/** Seconds in the trees before a warning, and before the one after a charge that hit: the heir gets their breath back, and loses time. */
	hush: number;
	hushHit: number;
	/** Each charge's warning, in order; there are as many charges. The aim is fixed for the last `lock` seconds. */
	tells: readonly number[];
	lock: number;
	speed: number;
	/** How far past the heir it runs. */
	past: number;
	/** Hearts a charge costs. */
	damage: number;
	/** Seconds it lies open after each charge that missed, and after one that hit. */
	open: readonly number[];
	openHit: readonly number[];
	/** Seconds it circles after the last, before it attacks from afar again: an heir who was hit has time to close in. */
	rest: number;
}

export const FORMS: Record<StagForm, FormTuning> = {
	'old-stag': {
		health: 30,
		radius: 1.1,
		speed: 2.6,
		holdDistance: 6,
		cooldown: 1.6,
		intro: 1.4,
		charge: { telegraph: 0.9, trackShare: 0.7, speed: 13, time: 0.75, chain: 1, chainTell: 0.6, hitRadius: 1.1 },
		sweep: { range: 3.2, telegraph: 0.6, hitRadius: 1.7, reach: 1.1, damage: 0.25 },
		recover: 0.8,
		chargeRecover: 1.6,
		missRecover: 0.8,
		dazed: 1.6,
		poise: 12,
		stagger: 0.45,
		guard: 0.25,
		retreat: { time: 0.6, speed: 9 },
		damage: 0.75,
		knockback: 9,
		knockScale: 0.15,
		hunt: { at: 0.5, early: 0.6, boundSpeed: 14, hush: 0.6, hushHit: 1.5, tells: [1.5, 1.2], lock: 0.5, speed: 15, past: 0.6, damage: 0.25, rest: 2.6, open: [1.3, 3], openHit: [0.6, 1.6] },
	},
	fawn: {
		health: 30,
		radius: 0.75,
		speed: 4,
		holdDistance: 8,
		cooldown: 1.1,
		intro: 1,
		charge: { telegraph: 0.65, trackShare: 0.75, speed: 15, time: 0.65, chain: 2, chainTell: 0.7, hitRadius: 0.9 },
		sweep: { range: 2.6, telegraph: 0.5, hitRadius: 1.4, reach: 0.9, damage: 0.5 },
		recover: 0.55,
		chargeRecover: 1.2,
		missRecover: 0.8,
		dazed: 1.1,
		poise: 10,
		stagger: 0.35,
		guard: 0.25,
		retreat: { time: 0.55, speed: 11 },
		damage: 0.5,
		knockback: 8,
		knockScale: 0.3,
	},
};

/** Kneels (yields) once its health is at or below this share of the maximum. */
export const YIELD_SHARE = 0.2;
/** Seconds after kneeling when nothing can hurt it, so a combo's follow-through never slays it by accident. */
export const KNEEL_GRACE = 0.8;
/** Where a friendly guardian steps aside to (room-local), west of the north lane, so the way to the seal is clear. */
export const REST_SPOT = { x: -5, z: -3 } as const;

/** Which guardian keeps which seal. In the room data, since settings/'s pointer reads it too (#571). */
export { SEAL_KEEPERS } from '../world/rooms/keepers';

/**
 * After a seal breaks (#215): the caption that says where to go next and, for a
 * seal with a way on beyond it, what in its room the light runs to: a block
 * (the river seal's castle portcullis) or a door (the forest seal's, to the river).
 */
export const SEAL_NEXT: Record<string, { caption: string | null; gate?: string; door?: string }> = {
	'seal-stone': { caption: 'seal.after.forest', door: 'river' },
	// No caption: generation/ takes the heir home to tell the family (#803).
	'river-seal': { caption: null, gate: 'portcullis' },
};

/**
 * The caption key for a seal just broken, or null for none. The forest seal's names the river door and the
 * waystone (#334), so it waits for the river: while that is shut it is the plain one.
 */
export function sealCaption(sealId: string, riverOpen: boolean): string | null {
	const next = sealId in SEAL_NEXT ? SEAL_NEXT[sealId]!.caption : 'seal.after';
	return next === 'seal.after.forest' && !riverOpen ? 'seal.after' : next;
}

/**
 * What a seal answers while its keeper still bars it (#436), by keeper (guardian id): `wary` for one
 * that must be faced or paid, `friendly` for one that only needs walking past. Says where it is and what to do.
 */
export const SEAL_BARRED: Record<string, { wary: string; friendly: string }> = {
	'old-stag': { wary: 'seal.barred.old-stag', friendly: 'seal.barred.old-stag.friendly' },
	troll: { wary: 'seal.barred.troll', friendly: 'seal.barred.troll.friendly' },
};

/** The line key for a seal its keeper bars. A keeper with no lines of its own gets the plain one. */
export function barredSealLine(keeper: string | undefined, friendly: boolean): string {
	const lines = keeper ? SEAL_BARRED[keeper] : undefined;
	return lines ? (friendly ? lines.friendly : lines.wary) : 'seal.barred';
}

/** The barred seal's answer: how long its line stays up, and the seconds before a press can bring it again (so mashing never restarts it). */
export const SEAL_ANSWER = { durationMs: 4500, repeat: 4.5 } as const;

/** Coins a guardian asks at its `toll-post` prop (the troll's 30, D36). A guardian not listed charges none. */
export const TOLLS: Record<string, number> = { troll: 30 };

/** The item a guardian gives once, after two generations of friendship (a spare, then a later heir let past). */
export const GIFTS: Record<string, string> = { troll: 'bridge-iron' };

/**
 * Talking to the troll and paying its toll. It guards from the deck, so the
 * heir talks to it from the bank: the talk reach covers the deck's south end.
 */
export const TALK = {
	/** Talk prompt reach from the troll's centre. */
	radius: 7,
	/** Its head, where its lines show. */
	headY: 3,
	/** Reach of the toll post's "Pay" prompt. */
	postRadius: 1.8,
	/** A friendly troll with its gift due hands it over once the heir comes this close. */
	giftRange: 4.5,
} as const;

/**
 * The gift: a push-in that frames the troll and the heir while the item is handed over (beats in gift.ts).
 * Hidden pins, as for every cinematic (#146).
 */
export const GIFT_SHOT = { id: 'troll-gift', distance: 10, pushMs: 600, holdMs: 3400, skipAfterMs: 1200 } as const;

/**
 * The bridge troll (Old Tollan, M3a). Seconds, metres, metres per second,
 * hearts. Big and slow: it lumbers along the deck and holds the heir at club
 * length. Crowding it draws the sweep; standing off draws the slam (which
 * lands at club length, past a heir who hugs it); far off draws a boulder.
 */
export interface TrollTuning {
	health: number;
	radius: number;
	speed: number;
	/** Distance it likes to hold from the heir: about where its club lands. */
	holdDistance: number;
	/** Seconds between attacks while it stalks the heir. */
	cooldown: number;
	/** Sweeps in a row at a heir who crowds it before it slams anyway (and the slam lands past them). */
	sweepsPerSlam: number;
	/** Seconds after the heir steps onto the deck before it moves. */
	intro: number;
	slam: {
		/** Club raised; the landing ring follows the heir for `trackShare` of it, then locks. */
		telegraph: number;
		trackShare: number;
		/** Where the club lands, ahead of its body. */
		reach: number;
		hitRadius: number;
		damage: number;
		knockback: number;
		/** The shockwave runs this far along the deck, away from the troll. */
		wave: number;
		waveRadius: number;
		/** A missed slam sticks the club in the deck: the big opening. */
		stuck: number;
		/** Pause after a slam that landed. */
		recover: number;
		/** A plank within this of the club's landing point breaks. */
		plankRadius: number;
	};
	lob: {
		/** Lobs instead of slamming when the heir is at least this far. */
		range: number;
		/** Longest wait between attacks while the heir is that far. */
		cooldown: number;
		telegraph: number;
		/** The landing ring tracks the heir for this share of the tell. */
		trackShare: number;
		/** Seconds the boulder is in the air. */
		flight: number;
		hitRadius: number;
		damage: number;
		knockback: number;
		/** Vulnerable after the throw. */
		recover: number;
	};
	sweep: {
		/** Sweeps instead of slamming when the heir is this close. */
		range: number;
		telegraph: number;
		reach: number;
		hitRadius: number;
		damage: number;
		/** Shoves the heir sideways, towards the rail. */
		knockback: number;
		/** Not an opening: crowding it is what the sweep punishes. */
		recover: number;
	};
	/** Damage it absorbs before a hit staggers it. Dash strikes count double. */
	poise: number;
	stagger: number;
	/** Most damage a hit does outside an opening (the stuck club, the throw's recovery). */
	guard: number;
	/** Seconds after a guarded chip in which further guarded blows glance off. */
	glance: number;
	/** After a stagger it steps back this far (seconds at `speed`), then slams. Neither can be staggered. */
	retreat: { time: number; speed: number };
	knockScale: number;
}

export const TROLL: TrollTuning = {
	health: 40,
	radius: 1.3,
	speed: 1.8,
	holdDistance: 4.4,
	cooldown: 3.75,
	sweepsPerSlam: 2,
	intro: 0.8,
	slam: { telegraph: 1, trackShare: 0.5, reach: 4.6, hitRadius: 1, damage: 0.5, knockback: 8, wave: 3, waveRadius: 0.6, stuck: 1.8, recover: 0.8, plankRadius: 0.6 },
	lob: { range: 7, cooldown: 1.2, telegraph: 0.8, trackShare: 0.6, flight: 0.7, hitRadius: 1.2, damage: 0.5, knockback: 5, recover: 1 },
	sweep: { range: 2.8, telegraph: 0.6, reach: 1.3, hitRadius: 1.9, damage: 0.25, knockback: 10, recover: 0.6 },
	poise: 14,
	stagger: 0.45,
	guard: 0.25,
	glance: 0.6,
	retreat: { time: 0.6, speed: 4 },
	knockScale: 0.08,
};

/**
 * The walls that bar the deck to a heir carried in by a held move (#334): `inset` inside
 * each edge, so the heir's centre stops short of the deck. They stand for `linger` seconds
 * after the move is let go, while the heir's run dies away. They only go up for a heir who
 * arrives within `reach` of the troll: its talk reach and a metre, so Talk is at hand where
 * they stop. A heir who comes in at the deck's far end walks on freely (#436). Metres.
 */
export const DECK_BAR = { inset: 0.4, thickness: 0.2, height: 2, linger: 0.25, reach: TALK.radius + 1 } as const;

/** A deck for the dev arena when the room has no troll spawn of its own (room-local, centred). */
export const DEV_DECK = { x: 0, z: 0, w: 5, d: 22 } as const;

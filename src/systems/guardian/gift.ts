import { GIFT_SHOT } from './tuning';

/**
 * The troll's gift as pure timing (#285). camera/ plays the push-in from one
 * `cinematic:request`; guardian/ stages the hold: the troll turns to the heir
 * and holds the iron out, it crosses to the heir, and the item is theirs the
 * moment it lands.
 */
export const GIFT_BEATS = {
	/** The hand starts out, with the iron in it. */
	reach: 400,
	/** The iron leaves its hand. */
	pass: 1700,
	/** It reaches the heir: `item:granted`, and hud/'s card. */
	land: 2500,
	/** The hand goes back down. */
	lower: 3100,
	end: GIFT_SHOT.pushMs * 2 + GIFT_SHOT.holdMs,
} as const;

const REACH_MS = 700;
const LOWER_MS = 600;

const unit = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

export interface GiftMoment {
	/** 0..1: the hand held out. */
	reach: number;
	/** 0..1 through the pass from its hand to the heir, or null while it still holds it. */
	pass: number | null;
	/** The iron is in sight: held, or on its way over. */
	shown: boolean;
}

/** What the gift looks like `ms` after the request. */
export function giftAt(ms: number): GiftMoment {
	const out = smooth(unit((ms - GIFT_BEATS.reach) / REACH_MS));
	const back = smooth(unit((ms - GIFT_BEATS.lower) / LOWER_MS));
	return {
		reach: out * (1 - back),
		pass: ms >= GIFT_BEATS.pass ? unit((ms - GIFT_BEATS.pass) / (GIFT_BEATS.land - GIFT_BEATS.pass)) : null,
		shown: ms >= GIFT_BEATS.reach && ms < GIFT_BEATS.land,
	};
}

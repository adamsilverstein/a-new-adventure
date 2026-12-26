import type { GiftTier, HeirGift } from '@core/kingdom';

/**
 * Pure rules for coming home (#589): when an heir may stop, and what they can
 * make for the next one. Only this heir's own coins count, so nothing carries
 * over from life to life but one shield.
 */

/** Coins an heir must bring home in their own life before the fire is lit for them. Breaking a seal lights it too. About half of the later lives in the scripted playtests (#581) found this many. */
export const HOME_COINS = 200;

/**
 * Coins that make each shield, plainest first. The best is the third, however rich the family.
 * In the scripted playtests 10 of 32 later lives found 300 coins and 6 found 400.
 */
const SHIELD_COINS: readonly [GiftTier, number][] = [
	[1, 0],
	[2, 300],
	[3, 400],
];

/** An heir close to a better shield is told so: this many coins short, or fewer. */
export const NEARLY = 50;

/** What this heir has done with their life so far. */
export interface Life {
	/** Coins banked in this life, and those in the pouch, which they bank by staying. */
	coins: number;
	sealsBroken: number;
}

/** There is a reason to stop: enough brought home, or a seal broken. A life cut short to skip ahead has neither. */
export function mayStay({ coins, sealsBroken }: Life): boolean {
	return sealsBroken > 0 || coins >= HOME_COINS;
}

export function giftTier(coins: number): GiftTier {
	return SHIELD_COINS.filter(([, needed]) => coins >= needed).at(-1)?.[0] ?? 1;
}

/** A little more would make a better shield. */
export function nearlyBetter(coins: number): boolean {
	return SHIELD_COINS.some(([, needed]) => coins < needed && needed - coins <= NEARLY);
}

/** A shield turns as many blows as its tier. */
export function giftFrom(name: string, coins: number): HeirGift {
	const tier = giftTier(coins);
	return { kind: 'shield', tier, left: tier, from: name };
}

/** The gift in a save, or null when there is none or it makes no sense (a hand-edited save). */
export function readGift(raw: unknown): HeirGift | null {
	if (raw === null || typeof raw !== 'object') return null;
	const { tier, left, from } = raw as Record<string, unknown>;
	if (tier !== 1 && tier !== 2 && tier !== 3) return null;
	if (typeof left !== 'number' || !Number.isInteger(left) || left < 0) return null;
	return { kind: 'shield', tier, left: Math.min(left, tier), from: typeof from === 'string' ? from : '' };
}

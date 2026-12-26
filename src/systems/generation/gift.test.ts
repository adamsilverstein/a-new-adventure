import { describe, expect, it } from 'vitest';
import { giftFrom, giftTier, HOME_COINS, mayStay, nearlyBetter, readGift } from './gift';

describe('coming home (#589)', () => {
	it('lights the fire for an heir with enough brought home, or a seal broken, and not before', () => {
		expect(mayStay({ coins: 0, sealsBroken: 0 })).toBe(false);
		expect(mayStay({ coins: HOME_COINS - 1, sealsBroken: 0 })).toBe(false);
		expect(mayStay({ coins: HOME_COINS, sealsBroken: 0 })).toBe(true);
		expect(mayStay({ coins: 0, sealsBroken: 1 })).toBe(true);
	});

	it('makes a better shield the more was brought home, and stops at the third', () => {
		expect([0, 299, 300, 399, 400, 100_000].map(giftTier)).toEqual([1, 1, 2, 2, 3, 3]);
		expect(giftFrom('Bryn', 300)).toEqual({ kind: 'shield', tier: 2, left: 2, from: 'Bryn' });
	});

	it('says a better one is near only when it is', () => {
		expect([200, 249, 250, 299, 300, 350, 399, 400, 900].map(nearlyBetter)).toEqual([false, false, true, true, false, true, true, false, false]);
	});

	it('reads a gift from any save, and drops one that makes no sense', () => {
		for (const bad of [undefined, null, 'shield', {}, { tier: 9, left: 9 }, { tier: 2, left: -1 }, { tier: 2, left: Number.NaN }, { tier: 2, left: 1.5 }]) expect(readGift(bad)).toBeNull();
		expect(readGift({ kind: 'shield', tier: 2, left: 40, from: 'Bryn' })).toEqual({ kind: 'shield', tier: 2, left: 2, from: 'Bryn' });
		expect(readGift({ kind: 'shield', tier: 3, left: 0, from: 'Bryn' })?.left).toBe(0);
	});
});

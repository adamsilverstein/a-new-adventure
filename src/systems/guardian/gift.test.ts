import { describe, expect, it } from 'vitest';
import { GIFT_BEATS, giftAt } from './gift';
import { GIFT_SHOT } from './tuning';

describe("the troll's gift, timing", () => {
	it('holds the iron out before it can be skipped, and lands it inside the hold', () => {
		expect(GIFT_BEATS.reach).toBeLessThan(GIFT_SHOT.skipAfterMs);
		expect(GIFT_BEATS.land).toBeLessThan(GIFT_SHOT.pushMs + GIFT_SHOT.holdMs);
		expect(GIFT_BEATS.end).toBeLessThan(6000);
	});

	it('reaches, passes, lands, then lowers the hand', () => {
		expect(giftAt(0)).toEqual({ reach: 0, pass: null, shown: false });
		expect(giftAt(GIFT_BEATS.pass - 1)).toMatchObject({ reach: 1, pass: null, shown: true });
		const mid = giftAt((GIFT_BEATS.pass + GIFT_BEATS.land) / 2);
		expect(mid).toMatchObject({ reach: 1, shown: true });
		expect(mid.pass).toBeCloseTo(0.5);
		expect(giftAt(GIFT_BEATS.land)).toMatchObject({ pass: 1, shown: false });
		expect(giftAt(GIFT_BEATS.end).reach).toBe(0);
	});
});

import { describe, expect, it } from 'vitest';
import { clearOf, GAP } from './clear';
import { CLEAR } from './duel';

describe('the part of the screen the HUD leaves to the heir (#651)', () => {
	it('is the usual one with nothing in the way', () => expect(clearOf(844, 390, [], null, [])).toEqual(CLEAR));

	it('ends just short of the highest box along the bottom and beside the thumbs', () => {
		const hints = { left: 200, top: 292.5, right: 600, bottom: 340 };
		const bar = { left: 200, top: 360, right: 600, bottom: 380 };
		const rest = { left: 0, top: 270, right: 200, bottom: 380 };
		const buttons = [{ left: 740, top: 290, right: 820, bottom: 370 }, { left: 600, top: 300, right: 700, bottom: 370 }];
		const clear = clearOf(800, 390, [bar, hints], rest, buttons);
		expect(clear.top).toBe(CLEAR.top);
		expect(clear.bottom).toBeCloseTo(0.5 - GAP);
		expect(clear.left).toBeCloseTo(0.5 - GAP);
		expect(clear.right).toBeCloseTo(0.5 - GAP);
	});

	it('ends under a bar at the top, as on a desktop', () => {
		const clear = clearOf(1280, 720, [{ left: 400, top: 10, right: 880, bottom: 108 }], null, []);
		expect(clear).toEqual({ ...CLEAR, top: 0.7 - GAP });
	});

	it('leaves somewhere to stand, however large the text', () => {
		const all = { left: 0, top: 200, right: 800, bottom: 390 };
		const clear = clearOf(800, 390, [all], all, [all]);
		for (const share of Object.values(clear)) expect(share).toBeGreaterThanOrEqual(0.3);
	});
});

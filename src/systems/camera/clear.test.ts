import { describe, expect, it } from 'vitest';
import { clearOf, GAP } from './clear';
import { OPEN } from './duel';

describe('the part of the screen the HUD leaves to the heir (#651)', () => {
	it('is the usual one with nothing in the way', () => expect(clearOf(844, 390, [], null, [])).toEqual(OPEN));

	it('ends just short of the highest box along the bottom and beside the thumbs', () => {
		const hints = { left: 200, top: 292.5, right: 600, bottom: 340 };
		const bar = { left: 200, top: 360, right: 600, bottom: 380 };
		const rest = { left: 0, top: 270, right: 200, bottom: 380 };
		const buttons = [{ left: 740, top: 290, right: 820, bottom: 370 }, { left: 600, top: 300, right: 700, bottom: 370 }];
		const clear = clearOf(800, 390, [bar, hints], rest, buttons);
		expect(clear.top).toBe(OPEN.top);
		expect(clear.bottom).toBeCloseTo(0.5 - GAP);
		expect(clear.thumbs.left).toBeCloseTo(0.5 - GAP);
		expect(clear.thumbs.right).toBeCloseTo(0.5 - GAP);
		// The sides are free above the highest of them.
		expect(clear.thumbs.below).toBeCloseTo((2 * 270) / 390 - 1 - GAP);
		expect([clear.left, clear.right]).toEqual([OPEN.left, OPEN.right]);
	});

	it('ends under a bar at the top, as on a desktop', () => {
		const clear = clearOf(1280, 720, [{ left: 400, top: 10, right: 880, bottom: 108 }], null, []);
		expect(clear).toEqual({ ...OPEN, top: 0.7 - GAP });
	});

	it('is narrower at the top beside the menu buttons', () => {
		const clear = clearOf(568, 320, [], null, [], [{ left: 10, top: 10, right: 60, bottom: 60 }, { left: 70, top: 10, right: 120, bottom: 60 }]);
		expect(clear.menu.left).toBeCloseTo(1 - 240 / 568 - GAP);
		expect(clear.menu.above).toBeCloseTo(1 - 120 / 320 - GAP);
		expect(clear.left).toBe(OPEN.left);
	});

	it('leaves somewhere to stand, however large the text', () => {
		const all = { left: 0, top: 200, right: 800, bottom: 390 };
		const clear = clearOf(800, 390, [all], all, [all]);
		for (const share of [clear.top, clear.bottom, clear.thumbs.left, clear.thumbs.right]) expect(share).toBeGreaterThanOrEqual(0.3);
	});

	it('gives way to the choice over a kneeling guardian as high as the middle of the screen (#750)', () => {
		const choice = { left: 150, top: 170, right: 420, bottom: 310 };
		const bottom = (kneeling: boolean) => clearOf(568, 320, [choice], null, [], [], kneeling).bottom;
		expect(bottom(false)).toBe(0.3);
		expect(bottom(true)).toBeCloseTo((2 * 170) / 320 - 1 - GAP);
	});
});

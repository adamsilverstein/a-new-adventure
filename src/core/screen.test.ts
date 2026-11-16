import { describe, expect, it } from 'vitest';
import { keepOnScreen } from './screen';

describe('keepOnScreen', () => {
	const screen = { width: 1280, height: 720 };
	const label = { width: 300, height: 30 };

	it('leaves a label that fits where it is', () => {
		expect(keepOnScreen({ x: 640, y: 360 }, label, screen)).toEqual({ x: 640, y: 360 });
	});

	it('pulls a centred label in from the right and left edges (#339)', () => {
		// The weir's islet: the label's centre at 1260 would run 140 px off the right.
		expect(keepOnScreen({ x: 1260, y: 240 }, label, screen)).toEqual({ x: 1280 - 8 - 150, y: 240 });
		expect(keepOnScreen({ x: 20, y: 240 }, label, screen)).toEqual({ x: 8 + 150, y: 240 });
	});

	it('pulls a label in from the top and bottom, by where its anchor sits', () => {
		expect(keepOnScreen({ x: 640, y: 5 }, label, screen)).toEqual({ x: 640, y: 8 + 15 });
		// Hanging above its anchor: the anchor may sit at the bottom, but not above the label's height.
		expect(keepOnScreen({ x: 640, y: 10 }, label, screen, 8, { x: 0.5, y: 1 })).toEqual({ x: 640, y: 8 + 30 });
		expect(keepOnScreen({ x: 640, y: 719 }, label, screen, 8, { x: 0.5, y: 1 })).toEqual({ x: 640, y: 712 });
	});

	it('keeps the start of a label wider than the screen in view', () => {
		expect(keepOnScreen({ x: 100, y: 100 }, { width: 2000, height: 30 }, screen).x).toBe(8 + 1000);
	});
});

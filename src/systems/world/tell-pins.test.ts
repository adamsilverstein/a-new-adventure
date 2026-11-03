import { describe, expect, it } from 'vitest';
import { PIN_EDGE, PIN_GAP, pinPoint, spreadPins } from './tell-pins';

describe('pinPoint', () => {
	it('hides the pin while the tell is on screen', () => {
		expect(pinPoint({ x: 0.5, y: -0.3 })).toBeNull();
		expect(pinPoint({ x: -0.94, y: 0.9 })).toBeNull();
		// An icon right at the top edge is partly in frame: pin its caption only, so no second icon stacks under it.
		expect(pinPoint({ x: 0.1, y: 0.97 })?.captionOnly).toBe(true);
		expect(pinPoint({ x: 1.03, y: 0.1 })?.captionOnly).toBeUndefined();
	});

	it('pins an off-screen tell to the edge in its direction', () => {
		// QA H1: forest-edge's east tell at x=1299 of 1280.
		const right = pinPoint({ x: 1.03, y: 0.1 })!;
		expect(right.x).toBeCloseTo(PIN_EDGE.x);
		expect(right.y / right.x).toBeCloseTo(0.1 / 1.03);
		// woodcutter-camp's shortcut tell, far below the frame.
		const below = pinPoint({ x: 0.05, y: -2.8 })!;
		// The bottom band sits above hud/'s bottom captions (#246 review).
		expect(below.y).toBeCloseTo(-PIN_EDGE.bottom);
		expect(PIN_EDGE.bottom).toBeLessThan(0.6);
		expect(Math.abs(below.x)).toBeLessThan(PIN_EDGE.x);
	});

	it('keeps pins inside the frame and clear of the corners', () => {
		for (const [x, y] of [[3, 3], [-5, 0.2], [0.1, 9], [-1.2, -1.1]] as const) {
			const at = pinPoint({ x, y })!;
			expect(Math.abs(at.x)).toBeLessThanOrEqual(PIN_EDGE.x + 1e-9);
			expect(at.y).toBeLessThanOrEqual(PIN_EDGE.y + 1e-9);
			expect(at.y).toBeGreaterThanOrEqual(-PIN_EDGE.bottom - 1e-9);
		}
	});

	it('flips a point behind the camera so the pin still points the right way', () => {
		const at = pinPoint({ x: -0.2, y: -0.5 }, true)!;
		expect(at.y).toBeGreaterThan(0);
	});
});

describe('spreadPins', () => {
	it('keeps pins on the same edge at least PIN_GAP apart, inside the edge', () => {
		const out = spreadPins([
			{ x: PIN_EDGE.x, y: 0.7 },
			null,
			{ x: PIN_EDGE.x, y: 0.72 },
			{ x: PIN_EDGE.x, y: 0.74 },
			{ x: -PIN_EDGE.x, y: 0.72 },
		]);
		expect(out[1]).toBeNull();
		const right = [out[0]!, out[2]!, out[3]!].map((p) => p.y).sort((a, b) => a - b);
		expect(right[1]! - right[0]!).toBeGreaterThanOrEqual(PIN_GAP - 1e-9);
		expect(right[2]! - right[1]!).toBeGreaterThanOrEqual(PIN_GAP - 1e-9);
		expect(Math.max(...right)).toBeLessThanOrEqual(PIN_EDGE.y + 1e-9);
		// A pin on the other edge is left alone.
		expect(out[4]).toEqual({ x: -PIN_EDGE.x, y: 0.72 });
	});

	it('leaves well-spaced pins where they are', () => {
		const pins = [{ x: 0.2, y: PIN_EDGE.y }, { x: -0.5, y: PIN_EDGE.y }];
		expect(spreadPins(pins)).toEqual(pins);
	});
});

import { describe, expect, it } from 'vitest';
import { PIN_EDGE, pinPoint } from './tell-pins';

describe('pinPoint', () => {
	it('hides the pin while the tell is on screen', () => {
		expect(pinPoint({ x: 0.5, y: -0.3 })).toBeNull();
		expect(pinPoint({ x: -0.94, y: 0.9 })).toBeNull();
	});

	it('pins an off-screen tell to the edge in its direction', () => {
		// QA H1: forest-edge's east tell at x=1299 of 1280.
		const right = pinPoint({ x: 1.03, y: 0.1 })!;
		expect(right.x).toBeCloseTo(PIN_EDGE.x);
		expect(right.y / right.x).toBeCloseTo(0.1 / 1.03);
		// woodcutter-camp's shortcut tell, far below the frame.
		const below = pinPoint({ x: 0.05, y: -2.8 })!;
		expect(below.y).toBeCloseTo(-PIN_EDGE.y);
		expect(Math.abs(below.x)).toBeLessThan(PIN_EDGE.x);
	});

	it('keeps pins inside the frame and clear of the corners', () => {
		for (const [x, y] of [[3, 3], [-5, 0.2], [0.1, 9], [-1.2, -1.1]] as const) {
			const at = pinPoint({ x, y })!;
			expect(Math.abs(at.x)).toBeLessThanOrEqual(PIN_EDGE.x + 1e-9);
			expect(Math.abs(at.y)).toBeLessThanOrEqual(PIN_EDGE.y + 1e-9);
		}
	});

	it('flips a point behind the camera so the pin still points the right way', () => {
		const at = pinPoint({ x: -0.2, y: -0.5 }, true)!;
		expect(at.y).toBeGreaterThan(0);
	});
});

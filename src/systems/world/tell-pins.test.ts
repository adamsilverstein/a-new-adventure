import { describe, expect, it } from 'vitest';
import { besideHeir, sitsOn, bottomBand, keepClear, nextClear, PIN_EDGE, PIN_GAP, pinPoint, spreadPins } from './tell-pins';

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
		expect(below.y).toBeCloseTo(-PIN_EDGE.bottom);
		// With a raised bottom band, it sits on that instead.
		expect(pinPoint({ x: 0.05, y: -2.8 }, false, 0.5)!.y).toBeCloseTo(-0.5);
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

describe('bottomBand (#249 review)', () => {
	it('keeps bottom pins above the top of the HUD stack where there is room, and out of the middle where there is not', () => {
		// The HUD's bottom stack, in CSS pixels from the bottom: roughly the same at every size, so a larger share of a small frame.
		for (const [height, stack] of [
			[720, 140],
			[720, 100],
			[540, 80],
		] as const) {
			const band = bottomBand(height - stack, height);
			const top = -1 + (2 * stack) / height;
			expect(-band).toBeGreaterThan(top + 0.1);
			expect(band).toBeLessThanOrEqual(PIN_EDGE.bottom);
		}
		// 640x360 with a caption up: the stack fills nearly half the frame, and the band stops short of the heir.
		expect(bottomBand(360 - 160, 360)).toBe(0.45);
	});

	it('falls back to the default band with no HUD, and never rises towards the middle', () => {
		expect(bottomBand(null, 720)).toBe(PIN_EDGE.bottom);
		expect(bottomBand(10, 720)).toBe(0.45);
	});
});

describe('keepClear (#249 review)', () => {
	// The minimap at 960x540, normalised.
	const minimap = { x0: 0.875, x1: 0.975, y0: 0.62, y1: 0.76 };

	it('slides a right-edge pin below the minimap and a top-edge one left of it', () => {
		const [right, top, clear, none] = keepClear([{ x: PIN_EDGE.x, y: 0.7 }, { x: 0.8, y: PIN_EDGE.y }, { x: PIN_EDGE.x, y: -0.2 }, null], minimap);
		expect(right!.x).toBe(PIN_EDGE.x);
		expect(right!.y).toBeLessThan(minimap.y0 - 0.1);
		expect(top!.y).toBe(PIN_EDGE.y);
		expect(top!.x).toBeLessThan(minimap.x0 - 0.05);
		expect(clear).toEqual({ x: PIN_EDGE.x, y: -0.2 });
		expect(none).toBeNull();
	});

	it('keeps moved pins PIN_GAP apart from each other and from pins already below (#249 review)', () => {
		const out = keepClear(
			[
				{ x: PIN_EDGE.x, y: 0.72 },
				{ x: PIN_EDGE.x, y: 0.64 },
				{ x: PIN_EDGE.x, y: 0.45 },
				{ x: 0.9, y: PIN_EDGE.y },
				{ x: 0.7, y: PIN_EDGE.y },
			],
			minimap,
		) as { x: number; y: number }[];
		const right = out.slice(0, 3).map((p) => p.y).sort((a, b) => b - a);
		expect(right[0]).toBeLessThanOrEqual(minimap.y0 - 0.12 + 1e-9);
		for (let i = 1; i < right.length; i++) expect(right[i - 1]! - right[i]!).toBeGreaterThanOrEqual(PIN_GAP - 1e-9);
		const top = out.slice(3).map((p) => p.x).sort((a, b) => b - a);
		expect(top[0]).toBeLessThanOrEqual(minimap.x0 - 0.1 + 1e-9);
		expect(top[0]! - top[1]!).toBeGreaterThanOrEqual(PIN_GAP - 1e-9);
	});

	it('leaves pins alone with no minimap', () => {
		const pins = [{ x: PIN_EDGE.x, y: 0.7 }];
		expect(keepClear(pins, null)).toBe(pins);
	});
});

describe('pin loop reuses its points (#200)', () => {
	it('pinPoint writes into the point it is given', () => {
		const out = { x: 0, y: 0 };
		expect(pinPoint({ x: 3, y: 0 }, false, PIN_EDGE.bottom, out)).toBe(out);
		expect(out).toEqual({ ...pinPoint({ x: 3, y: 0 }), captionOnly: false });
		expect(pinPoint({ x: 0, y: 0 }, false, PIN_EDGE.bottom, out)).toBeNull();
	});

	it('spreadPins and keepClear in place match their copying forms', () => {
		const make = () => [{ x: PIN_EDGE.x, y: 0.7 }, { x: PIN_EDGE.x, y: 0.68 }, null, { x: 0.9, y: PIN_EDGE.y }, { x: -0.2, y: -PIN_EDGE.bottom }, { x: -0.1, y: -PIN_EDGE.bottom }];
		const minimap = { x0: 0.875, x1: 0.975, y0: 0.62, y1: 0.76 };
		const copied = keepClear(spreadPins(make()), minimap);
		const points = make();
		const objects = points.slice();
		const moved = keepClear(spreadPins(points, PIN_EDGE.bottom, true), minimap, true);
		expect(moved).toBe(points);
		moved.forEach((p, i) => expect(p).toBe(objects[i]));
		expect(moved).toEqual(copied);
	});
});

describe('besideHeir (#702)', () => {
	const half = { x: 0.06, y: 0.12 };
	const heir = { x0: -0.05, x1: 0.05, y0: -0.6, y1: -0.3 };
	const free = () => true;

	it('steps along the bottom to the nearer side, and keeps to the side it stood on', () => {
		const right = besideHeir({ x: 0.01, y: -0.5 }, heir, half, 0, free)!;
		expect(right).toMatchObject({ side: 1, at: { y: -0.5 } });
		expect(right.at.x).toBeCloseTo(0.11);
		expect(sitsOn(right.at, { x: half.x - 1e-9, y: half.y }, heir)).toBe(false);
		expect(besideHeir({ x: 0.01, y: -0.5 }, heir, half, -1, free)!.side).toBe(-1);
	});

	it('steps up or down on a side edge', () => {
		const east = { x0: 0.8, x1: 0.9, y0: -0.1, y1: 0.2 };
		const up = besideHeir({ x: PIN_EDGE.x, y: 0.1 }, east, half, 0, free)!;
		expect(up.at.x).toBe(PIN_EDGE.x);
		expect(up.at.y).toBeCloseTo(0.32);
	});

	it('takes the far side when the near one is taken, and goes when both are', () => {
		expect(besideHeir({ x: 0.01, y: -0.5 }, heir, half, 0, (p) => p.x < 0)!.side).toBe(-1);
		expect(besideHeir({ x: 0.01, y: -0.5 }, heir, half, 0, () => false)).toBeNull();
	});

	it('takes a pin the edge puts a rounding error past it', () => {
		expect(besideHeir({ x: 0.01, y: 0.7400000000000001 }, { x0: -0.1, x1: 0.1, y0: 0.5, y1: 0.9 }, half, 0, free)).not.toBeNull();
	});
});

describe('nextClear', () => {
	it('takes the nearest clear spot on the edge, round the corner if need be, and null when there is none', () => {
		expect(nextClear({ x: 0, y: PIN_EDGE.y }, 0.5, 2, (p) => p.x > 0.3)).toMatchObject({ x: expect.closeTo(0.32, 1), y: PIN_EDGE.y });
		expect(nextClear({ x: 0.8, y: PIN_EDGE.y }, 0.5, 2, (p) => p.y < 0.6)).toMatchObject({ x: PIN_EDGE.x, y: expect.closeTo(0.59, 1) });
		expect(nextClear({ x: 0, y: 0.7 }, 0.5, 2, () => false)).toBeNull();
	});
});

import { type BufferGeometry, Color, SRGBColorSpace } from 'three';
import { describe, expect, it } from 'vitest';
import { cutFrames, groundFrames, heavyFrames, MARKS, type MarkKind, STROKE_ORDER, strokeMaterial, thrustFrames, WARNING_ORDER } from './strokes';

const reach = (g: BufferGeometry) => {
	const p = g.getAttribute('position');
	let r = 0;
	for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
	return r;
};

describe('drawn strokes', () => {
	it('draws every swing about as far as it hits', () => {
		// A swing of radius 1 reaches 1.85 m from the heir (tuning's attackReach + attackRadius).
		for (const frames of [cutFrames(), heavyFrames(), thrustFrames()]) for (const g of frames) {
			expect(reach(g)).toBeGreaterThan(1.2);
			expect(reach(g)).toBeLessThan(1.85);
		}
		// The slam's marks sit at the middle of the hit circle.
		for (const g of groundFrames()) expect(reach(g)).toBeLessThan(1.2);
	});

	it('has sound, small geometry in every frame', () => {
		const all = [...cutFrames(), ...heavyFrames(), ...thrustFrames(), ...groundFrames(), ...Object.values(MARKS).flatMap((make) => make())];
		for (const g of all) {
			const p = g.getAttribute('position');
			expect(p.count).toBeGreaterThan(0);
			expect(p.count / 3).toBeLessThan(260);
			expect([...(p.array as Float32Array)].every(Number.isFinite)).toBe(true);
		}
	});

	it('is told apart without hue: every contact mark opens with ink against a light middle', () => {
		for (const kind of Object.keys(MARKS) as MarkKind[]) {
			const c = MARKS[kind]()[0]!.getAttribute('color');
			const light = Array.from({ length: c.count }, (_, i) => new Color(c.getX(i), c.getY(i), c.getZ(i)).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).l);
			expect(Math.min(...light)).toBeLessThan(0.2);
			expect(Math.max(...light)).toBeGreaterThan(0.6);
		}
	});

	it('never hides a warning: it writes no depth and draws first', () => {
		expect(strokeMaterial().depthWrite).toBe(false);
		expect(STROKE_ORDER).toBeLessThan(WARNING_ORDER);
	});
});

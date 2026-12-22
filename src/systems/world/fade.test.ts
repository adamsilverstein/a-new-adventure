import { describe, expect, it } from 'vitest';
import { clearFade } from './fade';

/** Frames until the screen is clear at a steady `dt`. */
function framesToClear(dt: number): number {
	let frames = 0;
	for (let fade = 1; fade > 0; frames++) fade = clearFade(fade, dt);
	return frames;
}

describe('clearFade', () => {
	it('clears in 0.22 s at 60 and 30 fps', () => {
		expect(framesToClear(1 / 60) / 60).toBeCloseTo(0.22, 1);
		expect(framesToClear(1 / 30) / 30).toBeCloseTo(0.22, 1);
	});

	it('is still dark after the long frame a room build makes', () => {
		expect(clearFade(1, 0.25)).toBeGreaterThan(0.8);
	});

	it('stops at clear', () => {
		expect(clearFade(0.01, 1 / 60)).toBe(0);
	});
});

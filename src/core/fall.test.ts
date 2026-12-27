import { describe, expect, it } from 'vitest';
import { Fall, FALL_SECONDS } from './fall';

const pass = (fall: Fall, seconds: number): Fall => {
	for (let t = 0; t < seconds - 1e-6; t += 1 / 60) fall.update(1 / 60);
	return fall;
};
const after = (seconds: number): Fall => {
	const fall = new Fall();
	fall.start();
	return pass(fall, seconds);
};

describe('the heir\'s fall (#637)', () => {
	it('leaves the game alone until an heir falls', () => {
		const fall = pass(new Fall(), 1);
		fall.handOver();
		fall.wake();
		expect([fall.on, fall.slow, fall.near, fall.drained, fall.words, fall.dark]).toEqual([false, 1, 0, 0, 0, 0]);
	});

	it('is slow until the next heir\'s card, with the colour gone and the camera in before the words', () => {
		expect(after(0.05).drained).toBe(0);
		const seen = after(0.95);
		expect([seen.near, seen.drained, seen.words]).toEqual([1, 1, 0]);
		expect(after(FALL_SECONDS).slow).toBeLessThan(0.5);
		expect(after(1.3).words).toBe(1);
		expect(after(1.3).dark).toBe(0);
	});

	it('runs at full speed behind the card, and keeps the colour out until the next heir sets out', () => {
		const fall = after(0.6);
		fall.handOver();
		expect([fall.slow, fall.drained]).toEqual([1, 1]);
		fall.wake();
		expect([fall.on, fall.near, fall.drained]).toEqual([false, 0, 1]);
		// The room they wake in takes one long frame to build.
		fall.update(0.25);
		expect(fall.drained).toBeGreaterThan(0.9);
		expect(pass(fall, 2).drained).toBe(0);
	});
});

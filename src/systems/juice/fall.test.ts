import { describe, expect, it } from 'vitest';
import { Fall, FALL_SECONDS } from './fall';

const after = (seconds: number, fall = new Fall()): Fall => {
	fall.start();
	for (let t = 0; t < seconds - 1e-6; t += 1 / 60) fall.update(1 / 60);
	return fall;
};

describe('the heir\'s fall (#637)', () => {
	it('leaves the game alone until an heir falls', () => {
		const fall = new Fall();
		fall.update(1);
		expect([fall.on, fall.slow, fall.drained]).toEqual([false, 1, 0]);
		fall.hurry();
		expect(fall.on).toBe(false);
	});

	it('is slow for as long as the fall is watched, with the colour gone before it ends', () => {
		expect(after(0.05).drained).toBe(0);
		expect(after(0.05).slow).toBeLessThan(0.5);
		expect(after(FALL_SECONDS - 0.1).slow).toBeLessThan(0.5);
		expect(after(FALL_SECONDS - 0.1).drained).toBe(1);
		expect(after(FALL_SECONDS + 0.05).slow).toBe(1);
	});

	it('runs at full speed again on a press, and keeps the colour out until the next heir', () => {
		const fall = after(0.6);
		fall.hurry();
		expect([fall.slow, fall.drained]).toEqual([1, 1]);
		fall.end();
		expect([fall.on, fall.slow, fall.drained]).toEqual([false, 1, 0]);
	});
});

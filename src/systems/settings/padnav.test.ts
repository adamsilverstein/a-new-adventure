import { describe, expect, it } from 'vitest';
import { PadNavigator } from './padnav';

const pad = (...pressed: number[]) => Array.from({ length: 17 }, (_, i) => pressed.includes(i));

describe('PadNavigator', () => {
	it('fires once per press', () => {
		const nav = new PadNavigator();
		expect(nav.poll(pad(0), [], 0.016)).toEqual(['activate']);
		expect(nav.poll(pad(0), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(0), [], 0.016)).toEqual(['activate']);
	});

	it('repeats held directions after a delay, from d-pad or stick', () => {
		const nav = new PadNavigator();
		expect(nav.poll(pad(), [0, 0.9], 0.016)).toEqual(['down']);
		let repeats = 0;
		for (let i = 0; i < 60; i++) repeats += nav.poll(pad(), [0, 0.9], 1 / 60).length;
		// 1 s held: repeats start at 0.4 s, then every 0.1 s.
		expect(repeats).toBeGreaterThanOrEqual(5);
		expect(repeats).toBeLessThanOrEqual(7);
	});

	it('ignores buttons already down at reset', () => {
		const nav = new PadNavigator();
		nav.reset(pad(9), []);
		expect(nav.poll(pad(9), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(9), [], 0.016)).toEqual(['close']);
	});
});

describe('PadNavigator hitches', () => {
	it('does not repeat on one long frame', () => {
		const nav = new PadNavigator();
		const down = Array.from({ length: 17 }, (_, i) => i === 13);
		nav.poll(down, [], 0.016);
		expect(nav.poll(down, [], 0.5)).toEqual([]);
	});
});

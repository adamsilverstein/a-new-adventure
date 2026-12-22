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

describe('PadNavigator tabs and map', () => {
	it('switches tabs with LB and RB and toggles the map with Back, once per press', () => {
		const nav = new PadNavigator();
		expect(nav.poll(pad(5), [], 0.016)).toEqual(['nextTab']);
		expect(nav.poll(pad(5), [], 1)).toEqual([]);
		expect(nav.poll(pad(4), [], 0.016)).toEqual(['prevTab']);
		expect(nav.poll(pad(8), [], 0.016)).toEqual(['map']);
		expect(nav.poll(pad(8), [], 1)).toEqual([]);
	});

	it('ignores the Back press that opened the map', () => {
		const nav = new PadNavigator();
		nav.reset(pad(8), []);
		expect(nav.poll(pad(8), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(), [], 0.016)).toEqual([]);
		expect(nav.poll(pad(8), [], 0.016)).toEqual(['map']);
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

describe('PadNavigator right stick', () => {
	it('reads on or back with up and down, and is no direction', () => {
		const nav = new PadNavigator();
		expect(nav.poll(pad(), [0, 0, 0, 0.9], 0.016)).toEqual(['readOn']);
		expect(nav.poll(pad(), [0, 0, 0, 0], 0.016)).toEqual([]);
		expect(nav.poll(pad(), [0, 0, 0, -0.9], 0.016)).toEqual(['readBack']);
		expect(nav.poll(pad(), [0, 0, 0.9, 0], 0.016)).toEqual([]);
	});

	it('repeats slowly enough to read, and not from a stick held as the menu opened', () => {
		const nav = new PadNavigator();
		const held = [0, 0, 0, 0.9];
		let steps = 0;
		for (let i = 0; i < 120; i++) steps += nav.poll(pad(), held, 1 / 60).length;
		// 2 s held: one at once, one at 0.4 s, then one every 0.4 s.
		expect(steps).toBeGreaterThanOrEqual(5);
		expect(steps).toBeLessThanOrEqual(6);
		nav.reset(pad(), held);
		expect(nav.poll(pad(), held, 0.1)).toEqual([]);
	});
});

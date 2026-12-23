import { describe, expect, it } from 'vitest';
import { arrowCommand, PadNavigator, padAxes, sliderKey } from './padnav';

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

describe('PadNavigator held right stick', () => {
	const held = [0, 0, 0, 0.9];
	const repeats = (nav: PadNavigator, axes: readonly number[], buttons = pad()) => Array.from({ length: 60 }, () => nav.poll(buttons, axes, 1 / 60)).flat();

	it('waits for a new push after a tab or room change, though the stick stays down', () => {
		const nav = new PadNavigator();
		expect(nav.poll(pad(), held, 0.016)).toEqual(['readOn']);
		expect(nav.resting('readOn')).toBe(false);
		nav.restReads();
		expect(nav.resting('readOn')).toBe(true);
		expect(repeats(nav, held)).toEqual([]);
		expect(nav.poll(pad(), [0, 0, 0, 0], 0.016)).toEqual([]);
		expect(nav.poll(pad(), held, 0.016)).toEqual(['readOn']);
	});

	it('leaves the d-pad and the left stick repeating', () => {
		for (const [buttons, axes] of [[pad(13), []], [pad(), [0, 0.9]]] as const) {
			const nav = new PadNavigator();
			expect(nav.poll(buttons, axes, 0.016)).toEqual(['down']);
			nav.restReads();
			expect(repeats(nav, axes, buttons).length).toBeGreaterThanOrEqual(5);
		}
	});
});

describe('padAxes', () => {
	it('reads the right stick only from a standard pad, so a raw trigger resting at -1 sends nothing', () => {
		const axes = [0, 0.9, 0, -1];
		const poll = (mapping: GamepadMappingType) => new PadNavigator().poll(pad(), padAxes({ axes, mapping }), 0.016);
		expect(poll('standard')).toEqual(['down', 'readBack']);
		expect(poll('')).toEqual(['down']);
	});
});

describe('arrowCommand', () => {
	const all = (on: Parameters<typeof arrowCommand>[1]) => ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map((key) => arrowCommand(key, on));

	it('moves off a slider or a checkbox with up and down, and leaves left and right to it', () => {
		expect(all('slider')).toEqual(['up', 'down', null, null]);
		expect(all('checkbox')).toEqual(['up', 'down', null, null]);
	});

	it('leaves the map, the tab row and the room line their own arrows', () => {
		expect(all('map')).toEqual([null, null, null, null]);
		expect(all('tab')).toEqual(['up', 'down', null, null]);
		expect(all('line')).toEqual([null, null, 'left', 'right']);
	});

	it('is the d-pad anywhere else, and nothing for any other key', () => {
		expect(all('other')).toEqual(['up', 'down', 'left', 'right']);
		for (const key of ['PageDown', 'Home', 'End', '2', 'Enter']) expect(arrowCommand(key, 'slider')).toBeNull();
	});
});

describe('sliderKey', () => {
	const PAGE = ['PageUp', 'PageDown', 'Home', 'End'];
	const ARROW = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

	it('scrolls the list with the page keys, which a browser takes as big steps', () => {
		for (const key of PAGE) expect(sliderKey(key, {}), key).toBe('scroll');
	});

	it('holds the value under any key it would move by that is not a plain arrow', () => {
		for (const mod of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) for (const key of [...PAGE, ...ARROW]) expect(sliderKey(key, mod), `${key} ${JSON.stringify(mod)}`).toBe('hold');
		for (const key of PAGE) expect(sliderKey(key, { shiftKey: true }), `Shift ${key}`).toBe('hold');
	});

	it('leaves plain arrows and every other key alone', () => {
		for (const key of [...ARROW, 'Tab', 'Escape', 'm', '2']) {
			expect(sliderKey(key, {}), key).toBeNull();
			expect(sliderKey(key, { shiftKey: true }), `Shift ${key}`).toBeNull();
		}
		expect(sliderKey('r', { metaKey: true })).toBeNull();
	});
});

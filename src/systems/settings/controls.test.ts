import { DEFAULT_BINDINGS } from '@core/input/bindings';
import { describe, expect, it } from 'vitest';
import { controlLines } from './controls';

describe('controlLines', () => {
	it('lists keyboard keys, with the mouse button beside the attack key', () => {
		const lines = controlLines(DEFAULT_BINDINGS, 'keyboard');
		expect(lines.map((l) => l.action)).toEqual(['move', 'attack', 'dash', 'interact', 'cast', 'map', 'pause']);
		expect(lines.find((l) => l.action === 'move')!.keys).toEqual(['W', 'A', 'S', 'D']);
		expect(lines.find((l) => l.action === 'attack')!.keys).toEqual(['J', 'Left click']);
		expect(lines.find((l) => l.action === 'interact')!.keys).toEqual(['E']);
		expect(lines.find((l) => l.action === 'cast')!.keys).toEqual(['Q', 'Middle click']);
	});

	it('lists pad buttons and no keys for a gamepad player', () => {
		const lines = controlLines(DEFAULT_BINDINGS, 'gamepad');
		expect(lines.find((l) => l.action === 'move')!.keys).toEqual(['Left stick']);
		expect(lines.find((l) => l.action === 'attack')!.keys).toEqual(['X']);
		expect(lines.find((l) => l.action === 'pause')!.keys).toEqual(['Start']);
		expect(lines.flatMap((l) => l.keys).some((k) => /click|^[A-Z]$/.test(k) && !['A', 'B', 'X', 'Y'].includes(k))).toBe(false);
	});

	it('follows a remap', () => {
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.dash = ['KeyF'];
		expect(controlLines(bindings, 'keyboard').find((l) => l.action === 'dash')!.keys).toEqual(['F']);
	});

	it('lists the on-screen controls for a touch player, Map and Pause last, with no key or pad button (#426, #425)', () => {
		const lines = controlLines(DEFAULT_BINDINGS, 'touch');
		expect(lines.map((l) => l.action)).toEqual(['move', 'attack', 'dash', 'interact', 'map', 'pause']);
		expect(lines.map((l) => l.control)).toEqual(['move', 'attack', 'dash', 'interact', 'map', 'pause']);
		expect(lines.flatMap((l) => l.keys)).toEqual([]);
	});

	it('lists Cast on touch only while its button is on screen: with a spell in hand', () => {
		expect(controlLines(DEFAULT_BINDINGS, 'touch', true).map((l) => l.control)).toEqual(['move', 'attack', 'dash', 'interact', 'cast', 'map', 'pause']);
		// The keyboard and the pad list Cast either way, and no on-screen control.
		for (const device of ['keyboard', 'gamepad'] as const) {
			expect(controlLines(DEFAULT_BINDINGS, device, true)).toEqual(controlLines(DEFAULT_BINDINGS, device));
			expect(controlLines(DEFAULT_BINDINGS, device).some((l) => l.control)).toBe(false);
		}
	});

	it('does not follow a remap on touch, which has no bindings', () => {
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.dash = ['KeyF'];
		expect(controlLines(bindings, 'touch')).toEqual(controlLines(DEFAULT_BINDINGS, 'touch'));
	});
});

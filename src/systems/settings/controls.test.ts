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
});

import { DEFAULT_BINDINGS } from '@core/input/bindings';
import { describe, expect, it } from 'vitest';
import { teachKeys } from './teach';

describe('teachKeys', () => {
	it('names keyboard keys, and the click beside the attack key', () => {
		expect(teachKeys(DEFAULT_BINDINGS, 'keyboard')).toEqual({ move: ['W', 'A', 'S', 'D'], attack: ['J', 'Click'], dash: ['Space'], interact: ['E'] });
	});

	it('names pad buttons for a gamepad player', () => {
		expect(teachKeys(DEFAULT_BINDINGS, 'gamepad')).toEqual({ move: ['L stick'], attack: ['X'], dash: ['A'], interact: ['Y'] });
	});

	it('follows a remap, and drops Click once the mouse no longer attacks', () => {
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.attack = ['KeyF'];
		bindings.keyboard.moveUp = ['ArrowUp'];
		const keys = teachKeys(bindings, 'keyboard');
		expect(keys.attack).toEqual(['F']);
		expect(keys.move[0]).toBe('ArrowUp');
	});

	it('shows the on-screen controls on touch, whatever the keys are bound to (#426)', () => {
		const touch = { move: [{ control: 'move' }], attack: [{ control: 'attack' }], dash: [{ control: 'dash' }], interact: [{ control: 'interact' }] };
		expect(teachKeys(DEFAULT_BINDINGS, 'touch')).toEqual(touch);
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.attack = ['KeyF'];
		bindings.gamepad.dash = [5];
		expect(teachKeys(bindings, 'touch')).toEqual(touch);
	});

	it('names no key and no pad button on touch', () => {
		expect(Object.values(teachKeys(DEFAULT_BINDINGS, 'touch')).flat().filter((cap) => typeof cap === 'string')).toEqual([]);
	});
});

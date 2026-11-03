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
});

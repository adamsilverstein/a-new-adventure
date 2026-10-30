import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '@core/input/bindings';
import { bind, isValid, labelFor, ownerOf, unbind } from './remap';

const base = () => structuredClone(DEFAULT_BINDINGS);

describe('bind', () => {
	it('adds a free input to an action', () => {
		const r = bind(base(), 'keyboard', 'dash', 'KeyR');
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.bindings.keyboard.dash).toContain('KeyR');
		expect(r.movedFrom).toBeNull();
		expect(isValid(r.bindings)).toBe(true);
	});

	it('moves an input already used by another action', () => {
		const r = bind(base(), 'keyboard', 'attack', 'Space');
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.movedFrom).toBe('dash');
		expect(r.bindings.keyboard.dash).not.toContain('Space');
		expect(r.bindings.keyboard.attack).toContain('Space');
		expect(isValid(r.bindings)).toBe(true);
	});

	it('refuses to steal an action\'s only binding', () => {
		const b = base();
		b.gamepad.moveUp = [12];
		const r = bind(b, 'gamepad', 'dash', 12);
		expect(r).toEqual({ ok: false, reason: 'last-binding', owner: 'moveUp' });
	});

	it('is a no-op for an input the action already has', () => {
		const b = base();
		const r = bind(b, 'keyboard', 'dash', 'Space');
		expect(r.ok && r.bindings).toBe(b);
	});

	it('never mutates its input', () => {
		const b = base();
		const before = JSON.stringify(b);
		bind(b, 'keyboard', 'attack', 'Space');
		expect(JSON.stringify(b)).toBe(before);
	});
});

describe('unbind', () => {
	it('removes one binding but never the last', () => {
		const b = base();
		b.keyboard.dash = ['Space', 'KeyL'];
		const next = unbind(b, 'keyboard', 'dash', 'Space');
		expect(next?.keyboard.dash).toEqual(['KeyL']);
		expect(unbind(next!, 'keyboard', 'dash', 'KeyL')).toBeNull();
	});
});

describe('isValid and ownerOf', () => {
	it('accepts the defaults and rejects duplicates or empty actions', () => {
		expect(isValid(base())).toBe(true);
		const dup = base();
		dup.keyboard.attack = [...dup.keyboard.attack, 'Space'];
		expect(isValid(dup)).toBe(false);
		const empty = base();
		empty.gamepad.pause = [];
		expect(isValid(empty)).toBe(false);
		expect(ownerOf(base(), 'keyboard', 'KeyW')).toBe('moveUp');
		expect(ownerOf(base(), 'keyboard', 'F13')).toBeNull();
	});
});

describe('labelFor', () => {
	it('names keys, mouse buttons and pad buttons', () => {
		expect(labelFor('keyboard', 'KeyW')).toBe('W');
		expect(labelFor('keyboard', 'Mouse0')).toBe('Left click');
		expect(labelFor('keyboard', 'ShiftLeft')).toBe('Shift Left');
		expect(labelFor('keyboard', 'Escape')).toBe('Esc');
		expect(labelFor('keyboard', 'ArrowUp')).toBe('Up arrow');
		expect(labelFor('gamepad', 0)).toBe('A');
		expect(labelFor('gamepad', 9)).toBe('Start');
		expect(labelFor('gamepad', 20)).toBe('Button 20');
	});
});

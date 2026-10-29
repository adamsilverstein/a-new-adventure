import { describe, expect, it } from 'vitest';
import { bindingGlyph, formatHearts, heartFills, keyboardGlyph, nearestInteractable, pouchState, prettifyId } from './model';

describe('heartFills', () => {
	it('draws whole, half and empty hearts', () => {
		expect(heartFills(3, 3)).toEqual([1, 1, 1]);
		expect(heartFills(2.5, 3)).toEqual([1, 1, 0.5]);
		expect(heartFills(0.5, 3)).toEqual([0.5, 0, 0]);
		expect(heartFills(0, 3)).toEqual([0, 0, 0]);
	});

	it('rounds to quarters and clamps', () => {
		expect(heartFills(1.26, 2)).toEqual([1, 0.25]);
		expect(heartFills(-1, 2)).toEqual([0, 0]);
		expect(heartFills(5, 3)).toEqual([1, 1, 1]);
		expect(heartFills(1, 3.5)).toEqual([1, 0, 0, 0]);
	});

	it('formats without trailing zeros', () => {
		expect(formatHearts(2.5)).toBe('2.5');
		expect(formatHearts(3)).toBe('3');
		expect(formatHearts(1.24)).toBe('1.25');
	});
});

describe('pouchState', () => {
	it('grows with coins', () => {
		expect(pouchState(0, 3).tier).toBe(0);
		expect(pouchState(4, 3).tier).toBe(1);
		expect(pouchState(12, 3).tier).toBe(2);
		expect(pouchState(35, 3).tier).toBe(3);
		expect(pouchState(80, 3).tier).toBe(4);
	});

	it('is at risk when fat, or carrying anything on a dying heir', () => {
		expect(pouchState(12, 3).atRisk).toBe(false);
		expect(pouchState(35, 3).atRisk).toBe(true);
		expect(pouchState(4, 1).atRisk).toBe(true);
		expect(pouchState(0, 0.5).atRisk).toBe(false);
	});
});

describe('prettifyId', () => {
	it('turns ids into readable names', () => {
		expect(prettifyId('grandmothers-boots')).toBe('Grandmothers boots');
		expect(prettifyId('iron_ring')).toBe('Iron ring');
	});
});

describe('nearestInteractable', () => {
	const spot = (id: string, x: number, z: number, radius = 1.5, on = true) => ({ id, position: () => ({ x, y: 0, z }), radius, enabled: () => on });

	it('picks the nearest enabled spot in range, like player/', () => {
		const items = [spot('far', 5, 0), spot('near', 1, 0), spot('nearer-off', 0.5, 0, 1.5, false), spot('mid', 1.2, 0)];
		expect(nearestInteractable(items, { x: 0, z: 0 })?.id).toBe('near');
		expect(nearestInteractable(items, { x: 10, z: 10 })).toBeNull();
	});
});

describe('glyphs', () => {
	it('shows the key, skipping mouse buttons on keyboard', () => {
		expect(keyboardGlyph(['KeyE', 'KeyK'])).toBe('E');
		expect(keyboardGlyph(['Mouse1', 'Enter'])).toBe('Enter');
		expect(keyboardGlyph(['Mouse1'])).toBe('M1');
		expect(bindingGlyph(3)).toBe('Y');
		expect(bindingGlyph('ShiftLeft')).toBe('Shift');
	});
});

import { describe, expect, it } from 'vitest';
import { bindingGlyph, bubblePlacement, cooldownLeft, formatHearts, heartCaps, heartFills, healthShare, keyboardGlyph, nearestInteractable, pouchState, prettifyId, stackLabel } from './model';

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

describe('M2 HUD maths', () => {
	it('draws a part container for fractional max hearts', () => {
		expect(heartCaps(3)).toEqual([1, 1, 1]);
		expect(heartCaps(3.8)).toEqual([1, 1, 1, 0.75]);
		expect(heartCaps(3.5)).toEqual([1, 1, 1, 0.5]);
		expect(heartCaps(3.1)).toEqual([1, 1, 1]);
		expect(heartFills(3.8, 3.8)).toHaveLength(heartCaps(3.8).length);
	});

	it('runs a cooldown from full to empty', () => {
		expect(cooldownLeft(10, 11.2, 1.2)).toBeCloseTo(1);
		expect(cooldownLeft(10.6, 11.2, 1.2)).toBeCloseTo(0.5);
		expect(cooldownLeft(11.2, 11.2, 1.2)).toBe(0);
		expect(cooldownLeft(12, 11.2, 1.2)).toBe(0);
		expect(cooldownLeft(1, 2, 0)).toBe(0);
	});

	it('adds the stack count from the second copy', () => {
		expect(stackLabel('Fleet feather', undefined)).toBe('Fleet feather');
		expect(stackLabel('Fleet feather', 1)).toBe('Fleet feather');
		expect(stackLabel('Fleet feather', 2)).toBe('Fleet feather x2');
	});

	it('clamps guardian health to a share', () => {
		expect(healthShare(2, 10)).toBeCloseTo(0.2);
		expect(healthShare(-1, 10)).toBe(0);
		expect(healthShare(5, 0)).toBe(0);
	});

	it('places bubbles on screen and hides them behind the camera', () => {
		expect(bubblePlacement({ x: 0, y: 0, z: 0.5 }, 800, 600, 20)).toEqual({ x: 400, y: 300, visible: true });
		expect(bubblePlacement({ x: 2, y: 2, z: 0.5 }, 800, 600, 20)).toEqual({ x: 780, y: 40, visible: true });
		expect(bubblePlacement({ x: 0, y: 0, z: 1.5 }, 800, 600, 20).visible).toBe(false);
	});
});

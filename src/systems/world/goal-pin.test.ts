import { describe, expect, it } from 'vitest';
import { clearSpot, foeSize } from './goal-pin';
import { PIN_EDGE } from './tell-pins';

const attack = { x0: 0.7, x1: 1, y0: -1, y1: -0.4 };

describe('clearSpot', () => {
	it('leaves the star where it is with nothing over it', () => {
		const at = { x: 0.2, y: 0.1, edge: false };
		expect(clearSpot(at, [attack])).toEqual(at);
	});

	it('slides along the edge off a button', () => {
		const at = clearSpot({ x: PIN_EDGE.x, y: -0.6, edge: true }, [attack]);
		expect(at.edge).toBe(true);
		expect(at.x < attack.x0 || at.y > attack.y1).toBe(true);
		expect(Math.hypot(at.x - PIN_EDGE.x, at.y + 0.6)).toBeLessThan(0.4);
	});

	it('goes to the edge when its target is in view but under the HUD', () => {
		const at = clearSpot({ x: 0.85, y: -0.7, edge: false }, [attack]);
		expect(at.edge).toBe(true);
	});

	it('keeps above the bottom band', () => {
		expect(clearSpot({ x: 0, y: -0.74, edge: true }, [], 0.5).y).toBe(-0.5);
	});

	it('rides further in for a mark that needs the room, on every side', () => {
		expect(clearSpot({ x: 0, y: PIN_EDGE.y, edge: true }, [], 0.5, 0.12).y).toBeCloseTo(0.62);
		expect(clearSpot({ x: PIN_EDGE.x, y: -0.9, edge: true }, [], 0.5, 0.12)).toMatchObject({ x: 0.8, y: -0.38 });
		const bar = { x0: -0.3, x1: 0.3, y0: 0.55, y1: 1 };
		const at = clearSpot({ x: 0, y: PIN_EDGE.y, edge: true }, [bar], 0.5, 0.12);
		expect(at.y).toBeCloseTo(0.62);
		expect(Math.abs(at.x)).toBeGreaterThan(0.3);
	});

	it('stays put when nowhere is clear', () => {
		const at = { x: 0.86, y: 0.2, edge: true };
		expect(clearSpot(at, [{ x0: -1, x1: 1, y0: -1, y1: 1 }])).toEqual(at);
	});
});

describe('the size of a guardian\'s mark', () => {
	it('is a quarter smaller on a large screen, and grows for a blow on either', () => {
		expect(foeSize(390, false)).toBe(1);
		expect(foeSize(720, false)).toBe(0.75);
		for (const height of [390, 720]) expect(foeSize(height, true)).toBeGreaterThan(foeSize(height, false));
	});
});

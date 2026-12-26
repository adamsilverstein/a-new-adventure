import { describe, expect, it } from 'vitest';
import { inRect } from './geometry';
import { FALL_Y, PitTracker } from './pits';

describe('PitTracker', () => {
	const gap = { x: 0, z: 0, w: 1.5, d: 12 };
	const fresh = () => {
		const pits = new PitTracker();
		pits.reset([gap], { x: -8, z: 0 });
		return pits;
	};

	it('puts a heir who walks into a gap back where they last stood safely', () => {
		const pits = fresh();
		expect(pits.step({ x: -4, y: 0, z: 1 }, false)).toBeNull();
		expect(pits.step({ x: -1, y: 0, z: 1 }, false)).toBeNull();
		expect(pits.step({ x: 0, y: 0, z: 1 }, false)).toEqual({ kind: 'fall', to: { x: -4, z: 1 } });
	});

	it('falls once while the stick is held into the gap, then holds the heir at the lip', () => {
		const pits = fresh();
		pits.step({ x: -3, y: 0, z: 0 }, false);
		expect(pits.step({ x: 0, y: 0, z: 0 }, false)?.kind).toBe('fall');
		// Walking straight back in with the stick still held: stopped at the lip, no second fall.
		for (const x of [-2, -1, -0.9, -0.5, 0]) {
			const r = pits.step({ x, y: 0, z: 0 }, false, true);
			if (r) expect(r).toEqual({ kind: 'hold', to: { x: -1.15, z: 0 } });
		}
		// Letting go re-arms the pit.
		expect(pits.step({ x: -1.15, y: 0, z: 0 }, false, false)).toBeNull();
		expect(pits.step({ x: 0, y: 0, z: 0 }, false, true)?.kind).toBe('fall');
	});

	it('re-arms once the heir walks away from the gap', () => {
		const pits = fresh();
		pits.step({ x: -3, y: 0, z: 0 }, false);
		pits.step({ x: 0, y: 0, z: 0 }, false);
		expect(pits.step({ x: -4, y: 0, z: 0 }, false, true)).toBeNull();
		expect(pits.step({ x: 0, y: 0, z: 0 }, false, true)?.kind).toBe('fall');
	});

	it('lets a dash carry the heir over, even right after a fall', () => {
		const pits = fresh();
		pits.step({ x: -1.2, y: 0, z: 0 }, false);
		pits.step({ x: 0, y: 0, z: 0 }, false);
		expect(pits.step({ x: -0.5, y: 0, z: 0 }, true)).toBeNull();
		expect(pits.step({ x: 0.5, y: 0, z: 0 }, true)).toBeNull();
		expect(pits.step({ x: 2, y: 0, z: 0 }, false)).toBeNull();
		// Safe spot is now on the far side.
		expect(pits.step({ x: 0, y: 0, z: 0 }, false)).toEqual({ kind: 'fall', to: { x: 2, z: 0 } });
	});

	it('forgives clipping the edge, and catches falling through the floor', () => {
		const pits = fresh();
		expect(pits.step({ x: -0.5, y: 0, z: 0 }, false)).toBeNull();
		expect(pits.step({ x: 5, y: FALL_Y - 1, z: 0 }, false)).toEqual({ kind: 'fall', to: { x: -8, z: 0 } });
	});

	it('lands a heir on the lip when the floor they last stood on gives way (a broken plank)', () => {
		const gaps = [gap];
		const pits = new PitTracker();
		pits.reset(gaps, { x: -8, z: 0 });
		pits.step({ x: 3, y: 0, z: 0 }, false);
		// world/ grows the same list in place when a plank breaks under the heir.
		gaps.push({ x: 3, z: 0, w: 2, d: 2 });
		const r = pits.step({ x: 3, y: 0, z: 0 }, false);
		expect(r?.kind).toBe('fall');
		expect(r!.to).toEqual({ x: 3, z: -1.4 });
	});

	it('lands on the nearest floor clear of both gaps (a broken plank beside a missing one)', () => {
		// The troll deck: a missing plank and a broken one side by side across a 3 m deck.
		const missing = { x: 0, z: 0, w: 3, d: 1.5 };
		const plank = { x: 0, z: 2, w: 3, d: 1.5 };
		const gaps = [missing];
		const pits = new PitTracker();
		pits.reset(gaps, { x: 0, z: 8 });
		// On the plank, nearer the missing one: its nearest lip is inside the missing plank.
		pits.step({ x: 0, y: 0, z: 1.6 }, false);
		gaps.push(plank);
		const r = pits.step({ x: 0, y: 0, z: 1.6 }, false);
		expect(r?.kind).toBe('fall');
		expect(r!.to.z).toBeCloseTo(3.15);
		for (const g of gaps) expect(inRect(r!.to, g), JSON.stringify(r!.to)).toBe(false);
	});

	it('takes a heir who crossed on foot, over a dry river bed, as being on the side they reached', () => {
		const far = { x: gap.x + gap.w / 2 + 2, z: gap.z };
		const pits = new PitTracker();
		pits.reset([gap], { x: gap.x - gap.w / 2 - 2, z: gap.z });
		pits.settle(far);
		const r = pits.step({ x: gap.x, y: 0, z: gap.z }, false);
		expect(r).toEqual({ kind: 'fall', to: far });
	});
});

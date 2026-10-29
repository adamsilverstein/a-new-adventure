import { describe, expect, it } from 'vitest';
import { canHit, directionXZ, heirInvulnerable, knockbackDirection, overlaps } from './rules';

const v = (x: number, z: number) => ({ x, y: 0, z });

describe('combat rules', () => {
	it('teams: heir hits enemies and breakables, enemies hit only the heir', () => {
		expect(canHit('player', 'enemy')).toBe(true);
		expect(canHit('player', 'neutral')).toBe(true);
		expect(canHit('player', 'player')).toBe(false);
		expect(canHit('enemy', 'player')).toBe(true);
		expect(canHit('enemy', 'enemy')).toBe(false);
		expect(canHit('enemy', 'neutral')).toBe(false);
		expect(canHit('neutral', 'player')).toBe(false);
	});

	it('overlap ignores height', () => {
		expect(overlaps({ x: 0, y: 5, z: 0 }, 1, v(1.4, 0), 0.5)).toBe(true);
		expect(overlaps(v(0, 0), 1, v(1.6, 0), 0.5)).toBe(false);
	});

	it('direction falls back when points coincide', () => {
		expect(directionXZ(v(0, 0), v(0, 2), v(1, 0))).toEqual(v(0, 1));
		expect(directionXZ(v(1, 1), v(1, 1), v(3, 0))).toEqual(v(1, 0));
		expect(directionXZ(v(1, 1), v(1, 1), v(0, 0))).toEqual(v(0, 1));
	});

	it('knockback pushes away from the hit, biased along the swing', () => {
		const d = knockbackDirection(v(0, 0), v(0, 1), v(1, 0));
		expect(d.z).toBeGreaterThan(0.8);
		expect(d.x).toBeGreaterThan(0.3);
		expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
	});

	it('the heir is untouchable mid-dash, in i-frames, dead or out of play', () => {
		const base = { dashing: false, controllable: true, iframes: 0, health: 3 };
		expect(heirInvulnerable(base)).toBe(false);
		expect(heirInvulnerable({ ...base, dashing: true })).toBe(true);
		expect(heirInvulnerable({ ...base, iframes: 0.2 })).toBe(true);
		expect(heirInvulnerable({ ...base, controllable: false })).toBe(true);
		expect(heirInvulnerable({ ...base, health: 0 })).toBe(true);
	});
});

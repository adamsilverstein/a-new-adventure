import { describe, expect, it } from 'vitest';
import { BOLT, canCast, skipBolt, stepBolt, type Bolt } from './spell';

const DT = 1 / 60;
const bolt = (): Bolt => ({ id: 'ember#1', spell: { id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 }, x: 0, z: 0, dx: 1, dz: 0, travelled: 0, skips: 0, struck: [] });
const noWall = () => null;
const nothing = () => false;

describe('canCast', () => {
	it('fires the first cast, then waits out the cooldown', () => {
		expect(canCast(0, null, 1200)).toBe(true);
		expect(canCast(500, 0, 1200)).toBe(false);
		expect(canCast(1199, 0, 1200)).toBe(false);
		expect(canCast(1200, 0, 1200)).toBe(true);
		expect(canCast(5000, 0, 1200)).toBe(true);
	});
});

describe('stepBolt', () => {
	it('travels at bolt speed in a straight line', () => {
		const b = bolt();
		expect(stepBolt(b, DT, noWall, nothing)).toEqual({ kind: 'flying' });
		expect(b.x).toBeCloseTo(BOLT.speed * DT);
		for (let i = 0; i < 29; i++) stepBolt(b, DT, noWall, nothing);
		expect(b.x).toBeCloseTo(BOLT.speed * 0.5);
		expect(b.z).toBe(0);
	});

	it('fizzles at its range without bursting', () => {
		const b = bolt();
		const steps = [];
		for (let i = 0; i < 120; i++) {
			const step = stepBolt(b, DT, noWall, nothing);
			steps.push(step.kind);
			if (step.kind !== 'flying') break;
		}
		expect(steps.at(-1)).toBe('fizzled');
		expect(b.travelled).toBeCloseTo(BOLT.range);
		expect(steps).not.toContain('burst');
	});

	it('stops at a wall and bursts against it', () => {
		const b = bolt();
		// A wall face at x = 2.
		const wallAt = (x: number, _z: number, dx: number, _dz: number, distance: number) => (dx > 0 && x + distance + BOLT.radius >= 2 ? 2 - x : null);
		let step = stepBolt(b, DT, wallAt, nothing);
		while (step.kind === 'flying') step = stepBolt(b, DT, wallAt, nothing);
		expect(step).toMatchObject({ kind: 'burst', wall: true });
		expect(b.x).toBeCloseTo(2 - BOLT.radius);
		expect(b.x).toBeLessThan(2);
	});

	it('bursts on the first target it touches', () => {
		const b = bolt();
		const pot = (x: number, z: number, r: number) => Math.hypot(x - 3, z) <= r + 0.4;
		let step = stepBolt(b, DT, noWall, pot);
		let n = 1;
		while (step.kind === 'flying') {
			step = stepBolt(b, DT, noWall, pot);
			n++;
		}
		expect(step).toMatchObject({ kind: 'burst', wall: false });
		expect(Math.abs(b.x - 3)).toBeLessThanOrEqual(BOLT.radius + 0.4);
		expect(n).toBeLessThan(20);
	});

	it('never tunnels past a target narrower than one step', () => {
		const b = bolt();
		const thin = (x: number, z: number, r: number) => Math.hypot(x - 4, z) <= r + 0.05;
		let step = stepBolt(b, DT, noWall, thin);
		while (step.kind === 'flying') step = stepBolt(b, DT, noWall, thin);
		expect(step.kind).toBe('burst');
	});
});

describe('skipBolt', () => {
	const skipping = (skips: number, struck: string[] = []): Bolt => ({ ...bolt(), x: 4, z: 0, travelled: 4, skips, struck });

	it('turns towards the nearest target it has not struck, with a fresh range', () => {
		const b = skipping(1, ['a']);
		const ok = skipBolt(b, [
			{ id: 'a', x: 4.2, z: 0 },
			{ id: 'far', x: 4, z: 5 },
			{ id: 'near', x: 7, z: 0 },
		]);
		expect(ok).toBe(true);
		expect(b.dx).toBeCloseTo(1);
		expect(b.dz).toBeCloseTo(0);
		expect(b.travelled).toBe(0);
		expect(b.skips).toBe(0);
	});

	it('is spent with no skips left, nothing in range, or only struck targets', () => {
		expect(skipBolt(skipping(0), [{ id: 'b', x: 5, z: 0 }])).toBe(false);
		expect(skipBolt(skipping(1), [{ id: 'b', x: 4 + BOLT.skipRange + 0.1, z: 0 }])).toBe(false);
		const b = skipping(1, ['a']);
		expect(skipBolt(b, [{ id: 'a', x: 5, z: 0 }])).toBe(false);
		expect(b.skips).toBe(1);
	});

	it('flies on to burst on its second target', () => {
		const b = skipping(1, ['a']);
		skipBolt(b, [{ id: 'b', x: 4, z: 3 }]);
		let step = stepBolt(b, DT, noWall, (x, z, r) => Math.hypot(x - 4, z - 3) <= r + 0.4);
		for (let i = 0; i < 60 && step.kind === 'flying'; i++) step = stepBolt(b, DT, noWall, (x, z, r) => Math.hypot(x - 4, z - 3) <= r + 0.4);
		expect(step.kind).toBe('burst');
		expect(b.z).toBeGreaterThan(2);
	});
});

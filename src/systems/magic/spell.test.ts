import { describe, expect, it } from 'vitest';
import { BOLT, canCast, stepBolt, type Bolt } from './spell';

const DT = 1 / 60;
const bolt = (): Bolt => ({ id: 'ember#1', spell: { id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 }, x: 0, z: 0, dx: 1, dz: 0, travelled: 0 });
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

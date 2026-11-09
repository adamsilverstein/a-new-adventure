import { describe, expect, it } from 'vitest';
import { deflectBolt, firstTouch, judgeSwing, lateDeflect, stepProjectiles, timeToContact, type Projectile } from './projectiles';
import { DEFLECT, TUNING } from './tuning';

const SPEED = TUNING.caster.ranged!.projectileSpeed;
const R = TUNING.caster.ranged!.projectileRadius;
const HEIR = { x: 0, z: 0, r: 0.45 };
const WINDOW = DEFLECT.windowMs / 1000;

/** A bolt flying at the heir along -x that will touch it in `t` seconds. */
const incoming = (t: number, over: Partial<Projectile> = {}): Projectile => ({
	id: 'reed:c1#1',
	ownerId: 'reed:c1',
	x: HEIR.r + R + SPEED * t,
	z: 0,
	vx: -SPEED,
	vz: 0,
	radius: R,
	life: 3,
	tried: false,
	...over,
});
/** A swing reaching anything near the bolt, so only the timing decides. */
const swingAt = (p: Projectile) => ({ origin: { x: p.x, z: p.z }, radius: 1 });

describe('deflect window', () => {
	it('measures the time a bolt has left before it touches the heir', () => {
		expect(timeToContact(incoming(0.5), HEIR)).toBeCloseTo(0.5);
		expect(timeToContact(incoming(0), HEIR)).toBe(0);
		expect(timeToContact(incoming(0.5, { vx: SPEED }), HEIR)).toBeNull();
		expect(timeToContact(incoming(0.5, { z: 2 }), HEIR)).toBeNull();
	});

	it('deflects a bolt met at 180 ms or less from contact, and only swats one met earlier', () => {
		expect(judgeSwing(incoming(WINDOW - 0.005), swingAt(incoming(0)), HEIR, WINDOW)).toBe('deflect');
		expect(judgeSwing(incoming(WINDOW), swingAt(incoming(WINDOW)), HEIR, WINDOW)).toBe('deflect');
		expect(judgeSwing(incoming(WINDOW + 0.005), swingAt(incoming(WINDOW)), HEIR, WINDOW)).toBe('swat');
		expect(judgeSwing(incoming(0.02), swingAt(incoming(0.02)), HEIR, WINDOW)).toBe('deflect');
	});

	it('widens with HeirMods.deflectWindowMs', () => {
		const p = incoming(0.25);
		expect(judgeSwing(p, swingAt(p), HEIR, WINDOW)).toBe('swat');
		expect(judgeSwing(p, swingAt(p), HEIR, (DEFLECT.windowMs + 100) / 1000)).toBe('deflect');
	});

	it('only swats a bolt that would miss the heir, and ignores one out of reach', () => {
		const passing = incoming(0.1, { z: 1.5 });
		expect(judgeSwing(passing, swingAt(passing), HEIR, WINDOW)).toBe('swat');
		expect(judgeSwing(incoming(0.1), { origin: { x: -3, z: 0 }, radius: 1 }, HEIR, WINDOW)).toBeNull();
		expect(judgeSwing(incoming(0.1), swingAt(incoming(0.1)), null, WINDOW)).toBe('swat');
	});

	it('still meets a bolt that lands just after an early swing toward it', () => {
		const p = incoming(0);
		const toward = { x: 1, z: 0 };
		expect(lateDeflect(p, { direction: toward, age: WINDOW }, HEIR, WINDOW)).toBe(true);
		expect(lateDeflect(p, { direction: toward, age: WINDOW + 0.01 }, HEIR, WINDOW)).toBe(false);
		expect(lateDeflect(p, { direction: { x: -1, z: 0 }, age: 0.05 }, HEIR, WINDOW)).toBe(false);
		expect(lateDeflect(p, { direction: toward, age: 0.25 }, HEIR, (DEFLECT.windowMs + 100) / 1000)).toBe(true);
	});
});

describe('a returned bolt', () => {
	it('flies back at its caster, faster, and never asks to hit the heir', () => {
		const p = incoming(0.1);
		const caster = { x: 6, z: 2 };
		deflectBolt(p, caster, DEFLECT.speedScale, DEFLECT.life);
		expect(Math.hypot(p.vx, p.vz)).toBeCloseTo(SPEED * DEFLECT.speedScale);
		expect(Math.atan2(p.vz, p.vx)).toBeCloseTo(Math.atan2(caster.z - p.z, caster.x - p.x));
		expect(p.deflected).toBe(true);
		expect(stepProjectiles([p], 0.01, () => false, HEIR).touching).toEqual([]);
		expect(judgeSwing(p, swingAt(p), HEIR, WINDOW)).toBeNull();
	});

	it('goes straight back when its caster is gone', () => {
		const p = incoming(0.1);
		deflectBolt(p, null, 2, 1);
		expect(p.vx).toBeCloseTo(SPEED * 2);
		expect(p.vz).toBeCloseTo(0);
	});

	it('strikes the first body it touches', () => {
		const p = incoming(1);
		const near = { id: 'a', x: p.x + 0.5, z: 0, r: 0.45 };
		expect(firstTouch(p, [{ id: 'b', x: 9, z: 9, r: 0.45 }, near])).toBe(near);
		expect(firstTouch(p, [{ id: 'b', x: 9, z: 9, r: 0.45 }])).toBeNull();
	});
});

import { describe, expect, it } from 'vitest';
import { stepProjectiles, type Projectile } from './projectiles';

const shot = (over: Partial<Projectile> = {}): Projectile => ({ id: 'p', ownerId: 'c', x: 0, z: 0, vx: 6, vz: 0, radius: 0.3, life: 3, tried: false, ...over });

describe('enemy projectiles', () => {
	it('moves, then reports touching the heir once', () => {
		const p = shot();
		const target = { x: 1.2, z: 0, r: 0.45 };
		const first = stepProjectiles([p], 0.05, () => false, target);
		expect(first.touching).toEqual([]);
		expect(p.x).toBeCloseTo(0.3);
		const second = stepProjectiles([p], 0.05, () => false, target);
		expect(second.touching).toEqual([p]);
		// Dodged (no despawn): it keeps flying and never asks again.
		expect(stepProjectiles([p], 0.05, () => false, target).touching).toEqual([]);
	});

	it('expires on walls and when its life runs out', () => {
		expect(stepProjectiles([shot()], 0.1, (x) => x > 1, null).expired).toEqual([]);
		expect(stepProjectiles([shot({ x: 0.5 })], 0.1, (x) => x > 1, null).expired).toHaveLength(1);
		expect(stepProjectiles([shot({ life: 0.05 })], 0.1, () => false, null).expired).toHaveLength(1);
	});
});

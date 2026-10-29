import type { Vec2 } from '@core/types';

export interface Projectile {
	id: string;
	ownerId: string;
	x: number;
	z: number;
	vx: number;
	vz: number;
	radius: number;
	/** Seconds left before it fizzles. */
	life: number;
	/** Already asked combat/ to hit the heir. Each shot gets one try, so dashing through it is a dodge. */
	tried: boolean;
}

export interface ProjectileStep {
	/** Overlapping the heir for the first time this step: send a hit request. */
	touching: Projectile[];
	/** Hit a wall or ran out of life: remove. */
	expired: Projectile[];
}

/** Move every projectile one step. Pure, so the system and the tests share it. */
export function stepProjectiles(list: Projectile[], dt: number, blocked: (x: number, z: number) => boolean, target: (Vec2 & { r: number }) | null): ProjectileStep {
	const touching: Projectile[] = [];
	const expired: Projectile[] = [];
	for (const p of list) {
		p.x += p.vx * dt;
		p.z += p.vz * dt;
		p.life -= dt;
		if (p.life <= 0 || blocked(p.x, p.z)) {
			expired.push(p);
			continue;
		}
		if (!p.tried && target && Math.hypot(target.x - p.x, target.z - p.z) <= target.r + p.radius) {
			p.tried = true;
			touching.push(p);
		}
	}
	return { touching, expired };
}

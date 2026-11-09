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
	/** Sent back by a timed swing: flies at enemies, never at the heir. */
	deflected?: boolean;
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
		if (!p.tried && !p.deflected && target && Math.hypot(target.x - p.x, target.z - p.z) <= target.r + p.radius) {
			p.tried = true;
			touching.push(p);
		}
	}
	return { touching, expired };
}

type Circle = Vec2 & { r: number };

/** Seconds until a bolt flying straight touches `target`; 0 if already touching, null if it never will. */
export function timeToContact(p: Projectile, target: Circle): number | null {
	const dx = p.x - target.x;
	const dz = p.z - target.z;
	const reach = target.r + p.radius;
	const c = dx * dx + dz * dz - reach * reach;
	if (c <= 0) return 0;
	const a = p.vx * p.vx + p.vz * p.vz;
	const b = 2 * (dx * p.vx + dz * p.vz);
	const disc = b * b - 4 * a * c;
	if (a < 1e-9 || b >= 0 || disc < 0) return null;
	return (-b - Math.sqrt(disc)) / (2 * a);
}

/**
 * What a swing does to an enemy bolt at the moment it lands. Out of the swing's reach: nothing.
 * In reach, a bolt that would touch the heir within `windowS` goes back; any other is swatted, as in M1.
 */
export function judgeSwing(p: Projectile, swing: { origin: Vec2; radius: number }, heir: Circle | null, windowS: number): 'deflect' | 'swat' | null {
	if (p.deflected || Math.hypot(p.x - swing.origin.x, p.z - swing.origin.z) > swing.radius + p.radius) return null;
	const t = heir ? timeToContact(p, heir) : null;
	return t !== null && t <= windowS ? 'deflect' : 'swat';
}

/**
 * A bolt reaching the heir `age` seconds after a swing that missed it (the swing came early):
 * deflected if that's inside the window and the bolt comes from the side the heir swung at.
 */
export function lateDeflect(p: Projectile, swing: { direction: Vec2; age: number }, heir: Vec2, windowS: number, facing = 0): boolean {
	if (p.deflected || swing.age < 0 || swing.age > windowS) return false;
	const dx = p.x - heir.x;
	const dz = p.z - heir.z;
	const d = Math.hypot(dx, dz) || 1;
	const s = Math.hypot(swing.direction.x, swing.direction.z) || 1;
	return (dx * swing.direction.x + dz * swing.direction.z) / (d * s) > facing;
}

/** Turn a bolt round: at `toward` (its caster) if given, else straight back, `speedScale` times faster. */
export function deflectBolt(p: Projectile, toward: Vec2 | null, speedScale: number, life: number): void {
	const speed = Math.hypot(p.vx, p.vz) * speedScale;
	let dx = toward ? toward.x - p.x : -p.vx;
	let dz = toward ? toward.z - p.z : -p.vz;
	let d = Math.hypot(dx, dz);
	if (d < 1e-6) {
		dx = -p.vx;
		dz = -p.vz;
		d = Math.hypot(dx, dz) || 1;
	}
	p.vx = (dx / d) * speed;
	p.vz = (dz / d) * speed;
	p.deflected = true;
	p.tried = true;
	p.life = life;
}

/** The first body a returned bolt overlaps, or null. */
export function firstTouch<T extends Circle>(p: Projectile, bodies: readonly T[]): T | null {
	for (const b of bodies) if (Math.hypot(b.x - p.x, b.z - p.z) <= b.r + p.radius) return b;
	return null;
}

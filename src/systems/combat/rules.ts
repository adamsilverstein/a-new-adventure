import type { Team, Vec3 } from '@core/types';

/**
 * The lightest hit, in hearts, that the family shield turns (#589). Lighter ones (a swarm's nip, the
 * old stag's and the troll's sweeps) slip past it and hurt as usual, so a crowd of small bites can't wear it away.
 */
export const SHIELD_MIN = 0.5;

/** Seconds the heir can't be hurt after taking a hit. */
export const HURT_IFRAMES = 1;
/** Damage and knockback of dashing into a breakable. */
export const DASH_SMASH = { damage: 1, knockback: 8 } as const;
/** Extra reach on dash contact, so grazing a pot still smashes it. */
export const DASH_REACH = 0.15;

/** Enemy subkinds that burst like pots when the heir dashes through them. */
export const DASH_SMASHABLE_ENEMIES: ReadonlySet<string> = new Set(['swarm']);

/** Whether dash contact hits `target`: every breakable, and the enemies small enough to smash. */
export function dashSmashes(target: { kind: string; subkind: string }): boolean {
	return target.kind === 'breakable' || (target.kind === 'enemy' && DASH_SMASHABLE_ENEMIES.has(target.subkind));
}

/**
 * Dash contact damage: 1 to a breakable; an enemy pops outright, however much
 * health it has. Only enemies in DASH_SMASHABLE_ENEMIES ever take dash contact,
 * so widen that set knowing whatever joins it dies to one dash.
 */
export function dashDamage(target: { kind: string; health: number }): number {
	return target.kind === 'enemy' ? Math.max(DASH_SMASH.damage, target.health) : DASH_SMASH.damage;
}

/** Who each attacking team may hurt. Neutral breakables are hit by the heir only. */
export function canHit(attacker: Team, target: Team): boolean {
	if (attacker === 'player') return target !== 'player';
	if (attacker === 'enemy') return target === 'player';
	return false;
}

/** Circle overlap on the XZ plane. */
export function overlaps(a: Vec3, ra: number, b: Vec3, rb: number): boolean {
	return Math.hypot(b.x - a.x, b.z - a.z) <= ra + rb;
}

/** Unit XZ vector from `from` to `to`, or the normalised `fallback` when they coincide. */
export function directionXZ(from: Vec3, to: Vec3, fallback: Vec3): Vec3 {
	let x = to.x - from.x;
	let z = to.z - from.z;
	let len = Math.hypot(x, z);
	if (len < 1e-4) {
		x = fallback.x;
		z = fallback.z;
		len = Math.hypot(x, z);
	}
	return len < 1e-6 ? { x: 0, y: 0, z: 1 } : { x: x / len, y: 0, z: z / len };
}

/**
 * Knockback direction: mostly away from the hit, nudged along the swing so a
 * crowd scatters forward rather than sideways.
 */
export function knockbackDirection(origin: Vec3, target: Vec3, swing: Vec3): Vec3 {
	const away = directionXZ(origin, target, swing);
	const along = directionXZ({ x: 0, y: 0, z: 0 }, swing, away);
	return directionXZ({ x: 0, y: 0, z: 0 }, { x: away.x + along.x * 0.5, y: 0, z: away.z + along.z * 0.5 }, away);
}

/** Whether the heir shrugs off enemy damage right now: mid-dash, recently hurt, or not in play. */
export function heirInvulnerable(state: { dashing: boolean; controllable: boolean; iframes: number; health: number }): boolean {
	return state.dashing || !state.controllable || state.iframes > 0 || state.health <= 0;
}

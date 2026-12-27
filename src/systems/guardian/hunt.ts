import { collide, type Arena } from './arena';
import type { Brain, BrainAction, Target } from './brain';

/**
 * The Old Stag's second half (#636). At half health it bounds into the trees and the glade goes dark.
 * Two lit eyes and a strip on the ground say where it comes from; it charges out, and lies open after.
 * Then again from another side, and the light comes back.
 */
export type HuntState = 'bound' | 'lurk' | 'lurk-tell' | 'rush' | 'skid';

/** Where it may lurk: gaps in the ring of trees. Only the north and the sides, where its eyes face the camera. */
export const LURKS: readonly { x: number; z: number }[] = [
	{ x: -10.3, z: -2.4 },
	{ x: -7.4, z: -7.4 },
	{ x: 7.4, z: -7.4 },
	{ x: 10.3, z: -2.4 },
];
/** Metres from the heir a lurking place should be: time to see it, and near enough for the camera to hold both. */
const NEAR = 6.5;
const FAR = 12.5;
/** Metres out of the trees before anything stops it: it breaks through the hedge. */
const HEDGE = 4.5;

export interface Hunt {
	/** Charges begun. */
	charge: number;
	/** Where it lurks, or is bounding to. */
	at: { x: number; z: number };
	/** Length of this charge, and how much of it is run. */
	reach: number;
	run: number;
	/** Length of the bound in seconds. */
	leap: number;
}

export const hunting = (b: Brain): boolean => b.hunt !== null;

/** In the trees or on the way there: nothing reaches it. */
export const hidden = (b: Brain): boolean => b.state === 'bound' || b.state === 'lurk' || b.state === 'lurk-tell';

/** Whether the strip's aim is fixed, so a step aside is safe from now on. */
export const locked = (b: Brain): boolean => b.state === 'lurk-tell' && b.timer <= (b.tuning.hunt?.lock ?? 0);

/** The least health a hit may leave it, until it has broken off. */
export const huntFloor = (b: Brain, max: number): number => (b.tuning.hunt && !b.hunted ? max * b.tuning.hunt.at : 0);

/** The lurking place for the next charge: at a fair distance, and well round from the last. */
export function lurkFor(heir: { x: number; z: number }, from: { x: number; z: number }, last: { x: number; z: number } | null): { x: number; z: number } {
	const cost = (p: { x: number; z: number }) => {
		const d = Math.hypot(p.x - heir.x, p.z - heir.z);
		const unfair = Math.max(0, NEAR - d, d - FAR) * 10;
		// The second comes from the other side of the glade; the first from wherever is nearest to bound to.
		return unfair + (last ? (Math.sign(p.x) === Math.sign(last.x) ? 100 : 0) : Math.hypot(p.x - from.x, p.z - from.z));
	};
	return LURKS.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}

function bound(b: Brain, heir: { x: number; z: number }, last: Hunt | null): void {
	const at = lurkFor(heir, b, last && last.at);
	const d = Math.hypot(at.x - b.x, at.z - b.z);
	const leap = Math.max(0.45, d / b.tuning.hunt!.boundSpeed);
	b.hunt = { charge: last ? last.charge : 0, at, reach: 0, run: 0, leap };
	b.state = 'bound';
	b.timer = leap;
	b.kx = b.kz = 0;
	b.fx = (at.x - b.x) / (d || 1);
	b.fz = (at.z - b.z) / (d || 1);
}

/** Break off the fight for the trees. */
export function startHunt(b: Brain, heir: { x: number; z: number }): void {
	b.hunted = true;
	b.armour = false;
	b.poise = b.tuning.poise;
	bound(b, heir, null);
}

function aimAt(b: Brain, heir: Target): void {
	const dx = heir.x - b.x;
	const dz = heir.z - b.z;
	const d = Math.hypot(dx, dz) || 1;
	b.aimX = b.fx = dx / d;
	b.aimZ = b.fz = dz / d;
	b.hunt!.reach = d + b.tuning.hunt!.past;
}

/** One step of a hunt. `seen` is false while its eyes are out of the picture: no warning starts then. Returns true once it is over. */
export function stepHunt(b: Brain, dt: number, heir: Target | null, arena: Arena, seen: boolean, out: BrainAction[]): boolean {
	const h = b.hunt!;
	const t = b.tuning.hunt!;
	b.timer -= dt;
	switch (b.state) {
		case 'bound': {
			const left = Math.max(0, b.timer);
			const k = Math.min(1, dt / (left + dt));
			b.x += (h.at.x - b.x) * k;
			b.z += (h.at.z - b.z) * k;
			if (b.timer <= 0) {
				b.state = 'lurk';
				b.timer = t.hush[h.charge]!;
			}
			break;
		}
		case 'lurk': {
			if (!heir) break;
			aimAt(b, heir);
			if (b.timer > 0 || !seen) break;
			b.state = 'lurk-tell';
			b.timer = b.tellTotal = t.tells[h.charge]!;
			out.push({ type: 'telegraph', attack: 'charge', durationMs: b.timer * 1000 });
			break;
		}
		case 'lurk-tell':
			if (heir && !locked(b)) aimAt(b, heir);
			if (b.timer <= 0) {
				b.state = 'rush';
				b.landed = false;
				h.charge++;
			}
			break;
		case 'rush': {
			const step = t.speed * dt;
			h.run += step;
			const x = b.x + b.aimX * step;
			const z = b.z + b.aimZ * step;
			const moved = h.run < HEDGE ? { x, z, blocked: false } : collide(arena, x, z, b.tuning.radius);
			b.x = moved.x;
			b.z = moved.z;
			if (!b.landed) {
				const ahead = b.tuning.radius * 0.5;
				out.push({ type: 'attack', attack: 'rush', origin: { x: b.x + b.aimX * ahead, z: b.z + b.aimZ * ahead }, direction: { x: b.aimX, z: b.aimZ }, radius: b.tuning.charge.hitRadius, damage: t.damage, knockback: b.tuning.knockback });
			}
			if (!moved.blocked && h.run < h.reach) break;
			if (moved.blocked) out.push({ type: 'crash', x: b.x + b.aimX * b.tuning.radius, z: b.z + b.aimZ * b.tuning.radius });
			else {
				// It slides on a little.
				b.kx = b.aimX * t.speed;
				b.kz = b.aimZ * t.speed;
			}
			b.state = 'skid';
			b.timer = (b.landed ? t.openHit : t.open)[h.charge - 1]!;
			break;
		}
		case 'skid':
			if (b.timer > 0) break;
			if (h.charge >= t.tells.length || !heir) {
				b.hunt = null;
				return true;
			}
			bound(b, heir, h);
			break;
	}
	return false;
}

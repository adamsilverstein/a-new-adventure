import { collide, type Arena } from './arena';
import type { Brain, BrainAction, Target } from './brain';

/**
 * The Old Stag's second half (#636). At half health it bounds into the trees and the glade goes dark.
 * Two lit eyes and a strip on the ground say where it comes from; it charges out, and lies open after.
 * Then again from another side, and the light comes back.
 */
export type HuntState = 'bound' | 'lurk' | 'lurk-tell' | 'rush' | 'skid';

/** Where it may lurk: gaps in the ring of trees, but not the south ones, where its back would be to the camera. */
export const LURKS: readonly { x: number; z: number }[] = [
	{ x: -10.3, z: 2.4 },
	{ x: -10.3, z: -2.4 },
	{ x: -7.4, z: -7.4 },
	{ x: 7.4, z: -7.4 },
	{ x: 10.3, z: -2.4 },
	{ x: 10.3, z: 2.4 },
];
/** Metres from the heir a lurking place should be: never on top of them, and near enough for the camera to hold both. */
const NEAR = 6;
const FAR = 11.5;
/** An heir who comes this close to the hedge before the warning finds it gone to another. */
export const CROWDED = 4.5;
/** Times it may move on, from an heir too close or a place the HUD covers. After that it charges from where it is. */
const MOVES = 2;
/** Seconds the camera has to settle before a place counts as covered. */
const SETTLES = 0.4;
/** Metres out of the trees before anything stops it: it breaks through the hedge. */
const HEDGE = 4.5;

interface Point {
	x: number;
	z: number;
}

export interface Hunt {
	/** Charges begun. */
	charge: number;
	/** Where it lurks, or is bounding to. */
	at: Point;
	/** Where the last charge came from. */
	last: Point | null;
	/** Places it left again before this charge. */
	tried: readonly Point[];
	/** Length of this charge, and how much of it is run. */
	reach: number;
	run: number;
	/** Length of the bound in seconds. */
	leap: number;
}

/** In the trees or on the way there: nothing reaches it. */
export const hidden = (b: Brain): boolean => b.state === 'bound' || b.state === 'lurk' || b.state === 'lurk-tell';

/** 0 to 1 through the end of the warning, when the strip's aim is fixed and a step aside is safe. 0 before that. */
export const fixed = (b: Brain): number => {
	const lock = b.tuning.hunt?.lock ?? 0;
	return b.state === 'lurk-tell' && b.timer < lock ? 1 - Math.max(0, b.timer) / lock : 0;
};

/** The least health a hit may leave it, until it has broken off. */
export const huntFloor = (b: Brain, max: number): number => (b.tuning.hunt && !b.hunted ? max * b.tuning.hunt.at : 0);

/** Whether a hit that left it `health` sends it into the trees. */
export const huntDue = (b: Brain, health: number, max: number): boolean => !!b.tuning.hunt && !b.hunted && health <= max * (b.state === 'stagger' ? b.tuning.hunt.early : b.tuning.hunt.at);

/** Whether a charge from `p` runs into something before it reaches the heir. */
function barred(p: Point, heir: Point, arena: Arena, r: number): boolean {
	const d = Math.hypot(heir.x - p.x, heir.z - p.z);
	for (let run = HEDGE; run < d; run += 0.5) if (collide(arena, p.x + ((heir.x - p.x) / d) * run, p.z + ((heir.z - p.z) / d) * run, r).blocked) return true;
	return false;
}

/** The lurking place for the next charge: a fair distance from the heir with a clear run, and from another side than the last. */
export function lurkFor(heir: Point, from: Point, last: Point | null, arena: Arena, r: number, tried: readonly Point[] = []): Point {
	const cost = (p: Point) => {
		const dx = p.x - heir.x;
		const dz = p.z - heir.z;
		const d = Math.hypot(dx, dz);
		let out = Math.hypot(p.x - from.x, p.z - from.z) * 0.2 + Math.max(0, NEAR - d) * 40 + Math.max(0, d - FAR) * 10;
		if (barred(p, heir, arena, r)) out += 15;
		// Turned to an heir north of it, its eyes would be away from the camera.
		if (dz > 1) out += 15;
		if (last) {
			const l = Math.hypot(last.x - heir.x, last.z - heir.z) || 1;
			// Within 50 degrees of the last.
			if ((dx * (last.x - heir.x) + dz * (last.z - heir.z)) / (d * l) > 0.64) out += 25 - 10 * tried.length;
		}
		// The next gap along is likely covered too.
		for (const t of tried) out += p === t ? 1000 : Math.hypot(p.x - t.x, p.z - t.z) < 8 ? 20 : 0;
		return out;
	};
	return LURKS.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}

function bound(b: Brain, heir: Point, arena: Arena, charge: number, last: Point | null, tried: readonly Point[] = []): void {
	const at = lurkFor(heir, b, last, arena, b.tuning.radius, tried);
	const d = Math.hypot(at.x - b.x, at.z - b.z);
	const leap = Math.max(0.45, d / b.tuning.hunt!.boundSpeed);
	b.hunt = { charge, at, last, tried, reach: 0, run: 0, leap };
	b.state = 'bound';
	b.timer = leap;
	b.kx = b.kz = 0;
	b.fx = (at.x - b.x) / (d || 1);
	b.fz = (at.z - b.z) / (d || 1);
}

/** Break off the fight for the trees. */
export function startHunt(b: Brain, heir: Point, arena: Arena): void {
	b.hunted = true;
	b.armour = false;
	b.poise = b.tuning.poise;
	bound(b, heir, arena, 0, null);
}

function aimAt(b: Brain, heir: Target): void {
	const dx = heir.x - b.x;
	const dz = heir.z - b.z;
	const d = Math.hypot(dx, dz) || 1;
	b.aimX = b.fx = dx / d;
	b.aimZ = b.fz = dz / d;
	b.hunt!.reach = d + b.tuning.hunt!.past;
}

/** One step of a hunt. `seen` says whether its eyes are in the picture and clear of the HUD: no warning starts until they are, or it has nowhere better. Returns true once it is over. */
export function stepHunt(b: Brain, dt: number, heir: Target | null, arena: Arena, seen: () => boolean, out: BrainAction[]): boolean {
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
				b.timer = h.charge > 0 && b.landed ? t.hushHit : t.hush;
			}
			break;
		}
		case 'lurk': {
			if (!heir) {
				b.timer = Math.max(b.timer, t.hush);
				break;
			}
			aimAt(b, heir);
			if (b.timer > 0) break;
			if (h.tried.length < MOVES) {
				const crowded = Math.hypot(heir.x - b.x, heir.z - b.z) < CROWDED;
				if (crowded || !seen()) {
					if (crowded || b.timer <= -SETTLES) bound(b, heir, arena, h.charge, h.last, [...h.tried, h.at]);
					break;
				}
			}
			b.state = 'lurk-tell';
			b.timer = b.tellTotal = t.tells[h.charge]!;
			out.push({ type: 'telegraph', attack: 'charge', durationMs: b.timer * 1000 });
			break;
		}
		case 'lurk-tell':
			if (!heir) {
				// Nobody left to warn: it waits.
				b.state = 'lurk';
				break;
			}
			if (fixed(b) === 0) aimAt(b, heir);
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
			bound(b, heir, arena, h.charge, h.at);
			break;
	}
	return false;
}

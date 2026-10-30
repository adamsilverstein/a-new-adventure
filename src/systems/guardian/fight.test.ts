import { describe, expect, it } from 'vitest';
import { guardianGlade } from '../world/rooms/forest/guardian-glade';
import { buildArena } from './arena';
import { createBrain, damageTaken, fighting, hitBrain, kneelBrain, stepBrain, type Brain } from './brain';
import { shouldYield } from './memory';
import { FORMS, type GuardianForm } from './tuning';

/**
 * QA H3 (#76): a plain chase-and-swing fight, simulated step by step. The heir
 * runs straight at the guardian and mashes the three-hit combo, never
 * dodging. Numbers mirror player/ (run 7 m/s, reach 0.85, combo recoveries
 * 0.18/0.18/0.3, radii 1/1/1.3, knockback 6/6/10) and combat/ (1 s i-frames).
 */
const DT = 1 / 60;
const HEIR_R = 0.45;
const RUN = 7;
const REACH = 0.85;
const RECOVERY = [0.18, 0.18, 0.3];
const RADIUS = [1, 1, 1.3];
const KNOCKBACK = [6, 6, 10];
const IFRAMES = 1;

/** Swing damage per combo hit: no items, and the strongest M2 kit (ancestor blade plus founder's gauntlets). */
const BARE = [1, 1, 2];
const KITTED = [2, 2, 4];

interface Result {
	/** Seconds from the heir entering to the kneel, or Infinity. */
	kneel: number;
	swings: number;
	hearts: number;
	charges: number;
}

/** `halfDodge`: the heir side-steps every other charge that would have hit them, as a heir learning the tell would. */
function fight(form: GuardianForm, damage: number[], halfDodge = false, limit = 120): Result {
	const room = guardianGlade;
	const arena = buildArena(room, room.states.base);
	const b: Brain = createBrain(form, 0, 0);
	const t = FORMS[form];
	let health = t.health;
	// The heir walks in from the south door.
	const heir = { x: 0, z: 10, kx: 0, kz: 0 };
	let combo = 0;
	let busy = 0;
	let iframes = 0;
	const out: Result = { kneel: Infinity, swings: 0, hearts: 0, charges: 0 };
	/** Charges that would have hit so far, and whether the current one was side-stepped. */
	let threats = 0;
	let dodged = false;

	for (let time = 0; time < limit; time += DT) {
		// The guardian acts; any attack that touches an un-hurt heir lands.
		for (const a of stepBrain(b, DT, { x: heir.x, z: heir.z, r: HEIR_R }, arena)) {
			if (a.type === 'telegraph') dodged = false;
			if (a.type !== 'attack' || iframes > 0 || dodged) continue;
			if (Math.hypot(a.origin.x - heir.x, a.origin.z - heir.z) > a.radius + HEIR_R) continue;
			if (a.attack === 'charge' && halfDodge && ++threats % 2 === 0) {
				dodged = true;
				continue;
			}
			b.landed = true;
			out.hearts += a.attack === 'sweep' ? t.sweep.damage : t.damage;
			if (a.attack === 'charge') out.charges++;
			iframes = IFRAMES;
			heir.kx = a.direction.x * t.knockback;
			heir.kz = a.direction.z * t.knockback;
			busy = 0.3;
		}
		iframes = Math.max(0, iframes - DT);

		// The heir: knocked back, else run in, else swing.
		heir.x += heir.kx * DT;
		heir.z += heir.kz * DT;
		heir.kx *= Math.exp(-10 * DT);
		heir.kz *= Math.exp(-10 * DT);
		const dx = b.x - heir.x;
		const dz = b.z - heir.z;
		const d = Math.hypot(dx, dz) || 1;
		busy -= DT;
		if (busy > 0) continue;
		const inReach = d - t.radius <= REACH + RADIUS[combo]! - 0.2;
		if (!inReach) {
			const step = Math.min(RUN * DT, d - t.radius - HEIR_R);
			heir.x += (dx / d) * step;
			heir.z += (dz / d) * step;
			combo = 0;
			continue;
		}
		const hx = heir.x + (dx / d) * REACH;
		const hz = heir.z + (dz / d) * REACH;
		out.swings++;
		if (Math.hypot(b.x - hx, b.z - hz) <= RADIUS[combo]! + t.radius && fighting(b)) {
			const amount = damage[combo]!;
			health -= damageTaken(b, amount);
			if (shouldYield(health, t.health)) {
				kneelBrain(b);
				out.kneel = time;
				return out;
			}
			hitBrain(b, { direction: { x: dx / d, z: dz / d }, knockback: KNOCKBACK[combo]!, amount, heavy: false });
		}
		busy = RECOVERY[combo]!;
		combo = (combo + 1) % 3;
	}
	return out;
}

/** Hearts a heir starts with, before any heartwood acorns. */
const HEARTS = 3;

describe('guardian fight, plain chase-and-swing (QA H3)', () => {
	for (const [kit, damage] of [['no items', BARE], ['blade and gauntlets', KITTED]] as const) {
		it(`a heir who never dodges sees the stag charge, and reaches the kneel alive (${kit})`, () => {
			const r = fight('old-stag', damage);
			expect(r.charges).toBeGreaterThanOrEqual(2);
			expect(r.kneel).toBeGreaterThanOrEqual(9);
			expect(r.kneel).toBeLessThan(40);
			// The spare-or-slay choice is the playtest's third question: a non-dodger must live to see it.
			expect(r.hearts).toBeLessThanOrEqual(HEARTS - 1);
		});

		it(`a heir who dodges half the charges keeps most of their hearts against the stag (${kit})`, () => {
			const r = fight('old-stag', damage, true);
			expect(r.kneel).toBeLessThan(Infinity);
			expect(r.hearts).toBeLessThanOrEqual(1);
		});

		it(`the fawn is harder than the stag, but a half-dodger survives it (${kit})`, () => {
			const stag = fight('old-stag', damage);
			const r = fight('fawn', damage);
			const half = fight('fawn', damage, true);
			expect(r.charges).toBeGreaterThanOrEqual(2);
			expect(r.hearts).toBeGreaterThan(stag.hearts);
			expect(half.kneel).toBeLessThan(Infinity);
			expect(half.hearts).toBeLessThanOrEqual(HEARTS - 1);
		});
	}
});

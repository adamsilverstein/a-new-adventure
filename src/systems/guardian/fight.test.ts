import { describe, expect, it } from 'vitest';
import { guardianGlade } from '../world/rooms/forest/guardian-glade';
import { buildArena, inRect } from './arena';
import { createBrain, damageTaken, fighting, hitBrain, kneelBrain, stepBrain, type Brain } from './brain';
import { hidden, huntFloor, startHunt } from './hunt';
import { shouldYield } from './memory';
import { testDeck } from './fixtures';
import { createTroll, hitTroll, provokeTroll, sitTroll, stepTroll, trollDamageTaken, trollFighting } from './troll';
import { FORMS, TROLL, type StagForm } from './tuning';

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
/** The founder's gauntlets alone: a heavier finisher. QA's non-dodger that died at 12.1 s carried only these. */
const GAUNTLETS = [1, 1, 3];

/** Hearts a heir starts with, before any heartwood acorns. */
const HEARTS = 3;

interface Result {
	/** Seconds from the heir entering to the kneel, or Infinity if it never kneels. */
	kneel: number;
	/** The heir ran out of hearts first. */
	died: boolean;
	swings: number;
	/** Hearts lost. */
	hearts: number;
	charges: number;
}

/**
 * `halfDodge`: the heir side-steps every other charge that would have hit it,
 * starting with the first (`'first'`) or the second (`'second'`), so it really
 * dodges half of them whatever the kit. Tests run both.
 */
type HalfDodge = 'first' | 'second';
const HALF_DODGES: HalfDodge[] = ['first', 'second'];

function fight(form: StagForm, damage: number[], halfDodge: HalfDodge | false = false, limit = 120): Result {
	/** Charges that would have hit so far. */
	let threats = 0;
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
	const out: Result = { kneel: Infinity, died: false, swings: 0, hearts: 0, charges: 0 };
	/** The current charge is being side-stepped. */
	let dodged = false;

	for (let time = 0; time < limit; time += DT) {
		// The guardian acts; any attack that touches an un-hurt heir lands.
		for (const a of stepBrain(b, DT, { x: heir.x, z: heir.z, r: HEIR_R }, arena)) {
			if (a.type === 'telegraph') dodged = false;
			if (a.type !== 'attack' || iframes > 0 || dodged) continue;
			if (Math.hypot(a.origin.x - heir.x, a.origin.z - heir.z) > a.radius + HEIR_R) continue;
			// The first moment a charge would hit decides whether this one is side-stepped.
			if (a.attack !== 'sweep' && halfDodge && threats++ % 2 === (halfDodge === 'first' ? 0 : 1)) {
				dodged = true;
				continue;
			}
			b.landed = true;
			out.hearts += a.attack === 'rush' ? a.damage : a.attack === 'sweep' ? t.sweep.damage : t.damage;
			if (a.attack !== 'sweep') out.charges++;
			iframes = IFRAMES;
			heir.kx = a.direction.x * t.knockback;
			heir.kz = a.direction.z * t.knockback;
			busy = 0.3;
			if (out.hearts >= HEARTS) {
				out.died = true;
				return out;
			}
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
		// It is in the trees: they wait for it in the open.
		if (hidden(b)) continue;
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
			const floor = huntFloor(b, t.health);
			health = Math.max(floor, health - damageTaken(b, amount));
			if (floor && health <= floor) {
				startHunt(b, heir);
				continue;
			}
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

describe('guardian fight, plain chase-and-swing (QA H3)', () => {
	for (const [kit, damage] of [['no items', BARE], ['gauntlets', GAUNTLETS], ['blade and gauntlets', KITTED]] as const) {
		it(`a heir who never dodges sees the stag charge, and reaches the kneel alive (${kit})`, () => {
			const r = fight('old-stag', damage);
			// The spare-or-slay choice is the playtest's third question: a non-dodger must live to see it.
			// QA's real non-dodger took more hits than this sim's (#132: one died at 12.1 s), so keep half the hearts as margin.
			expect(r.died).toBe(false);
			expect(r.hearts).toBeLessThanOrEqual(HEARTS / 2);
			expect(r.charges).toBeGreaterThanOrEqual(2);
			expect(r.kneel).toBeGreaterThanOrEqual(8);
			expect(r.kneel).toBeLessThanOrEqual(18);
		});

		for (const phase of HALF_DODGES) {
			it(`a heir who dodges every other charge (from the ${phase}) loses at most a heart to the stag (${kit})`, () => {
				const r = fight('old-stag', damage, phase);
				expect(r.died).toBe(false);
				expect(r.kneel).toBeLessThan(Infinity);
				expect(r.hearts).toBeLessThanOrEqual(1);
			});
		}

		it(`the fawn is harder than the stag, but a half-dodger survives it (${kit})`, () => {
			const stag = fight('old-stag', damage);
			const r = fight('fawn', damage);
			// Harder: it lands more charges (in pairs, half a heart each) and costs at least as many hearts.
			expect(r.charges).toBeGreaterThan(stag.charges);
			expect(r.hearts).toBeGreaterThanOrEqual(stag.hearts);
			for (const phase of HALF_DODGES) {
				const half = fight('fawn', damage, phase);
				expect(half.died, phase).toBe(false);
				expect(half.hearts, phase).toBeLessThanOrEqual(HEARTS - 1);
				expect(half.kneel, phase).toBeGreaterThan(fight('old-stag', damage, phase).kneel);
			}
		});
	}
});

interface TrollResult extends Result {
	slams: number;
	stuck: number;
	lobs: number;
	sweeps: number;
}

/**
 * The troll on its deck (M3 brief, W1-08). The same plain heir walks onto the
 * deck from the south, which starts the fight, then chases and mashes the
 * combo. The rails hold it on the deck. `halfDodge` side-steps every other
 * attack that would have hit.
 */
function trollFight(damage: number[], halfDodge: HalfDodge | false = false, limit = 120): TrollResult {
	const room = testDeck;
	const spawn = room.states.base.spawns[0]!;
	const deck = spawn.arena!;
	const arena = { ...buildArena(room, room.states.base), bounds: deck };
	const b = createTroll(spawn.x, spawn.z);
	const t = TROLL;
	let health = t.health;
	const heir = { x: 0, z: room.spawn.z, kx: 0, kz: 0 };
	let combo = 0;
	let busy = 0;
	let iframes = 0;
	let threats = 0;
	let dodged = false;
	const out: TrollResult = { kneel: Infinity, died: false, swings: 0, hearts: 0, charges: 0, slams: 0, stuck: 0, lobs: 0, sweeps: 0 };

	for (let time = 0; time < limit; time += DT) {
		if (inRect(deck, heir.x, heir.z)) provokeTroll(b);
		for (const a of stepTroll(b, DT, { x: heir.x, z: heir.z, r: HEIR_R }, arena)) {
			if (a.type === 'telegraph') {
				dodged = false;
				if (a.attack === 'lob') out.lobs++;
				if (a.attack === 'sweep') out.sweeps++;
			}
			if (a.type !== 'attack' || iframes > 0 || dodged) continue;
			if (Math.hypot(a.origin.x - heir.x, a.origin.z - heir.z) > a.radius + HEIR_R) continue;
			if (halfDodge && threats++ % 2 === (halfDodge === 'first' ? 0 : 1)) {
				dodged = true;
				continue;
			}
			b.landed = true;
			out.hearts += a.damage;
			iframes = IFRAMES;
			heir.kx = a.direction.x * a.knockback;
			heir.kz = a.direction.z * a.knockback;
			busy = 0.3;
			if (out.hearts >= HEARTS) {
				out.died = true;
				break;
			}
		}
		out.slams = b.slams;
		out.stuck = b.stuckClubs;
		if (out.died) return out;
		iframes = Math.max(0, iframes - DT);

		heir.x += heir.kx * DT;
		heir.z += heir.kz * DT;
		heir.kx *= Math.exp(-10 * DT);
		heir.kz *= Math.exp(-10 * DT);
		// The rails hold the heir on the deck once they are on it.
		if (inRect(deck, heir.x, heir.z)) heir.x = Math.min(Math.max(heir.x, deck.x - deck.w / 2 + HEIR_R), deck.x + deck.w / 2 - HEIR_R);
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
		if (Math.hypot(b.x - hx, b.z - hz) <= RADIUS[combo]! + t.radius && trollFighting(b)) {
			const amount = damage[combo]!;
			if (b.state === 'guard') provokeTroll(b);
			const dealt = trollDamageTaken(b, amount);
			health -= dealt;
			if (shouldYield(health, t.health)) {
				sitTroll(b);
				out.kneel = time;
				return out;
			}
			hitTroll(b, { direction: { x: dx / d, z: dz / d }, knockback: KNOCKBACK[combo]!, amount: dealt, heavy: false });
		}
		busy = RECOVERY[combo]!;
		combo = (combo + 1) % 3;
	}
	return out;
}

describe('troll fight, plain chase-and-swing on the deck (M3 brief)', () => {
	for (const [kit, damage] of [['no items', BARE], ['gauntlets', GAUNTLETS], ['blade and gauntlets', KITTED]] as const) {
		it(`a heir who never dodges kneels it in 25-45 s, after 2+ slams and a stuck club, on half their hearts (${kit})`, () => {
			const r = trollFight(damage);
			// The stag's rule from #132, with the same margin: QA's real non-dodger takes more hits than the sim's.
			expect(r.died).toBe(false);
			expect(r.hearts).toBeLessThanOrEqual(HEARTS / 2);
			expect(r.slams).toBeGreaterThanOrEqual(2);
			expect(r.stuck).toBeGreaterThanOrEqual(1);
			expect(r.kneel).toBeGreaterThanOrEqual(25);
			expect(r.kneel).toBeLessThanOrEqual(45);
		});

		for (const phase of HALF_DODGES) {
			it(`a heir who dodges every other attack (from the ${phase}) reaches the yield with a heart left (${kit})`, () => {
				const r = trollFight(damage, phase);
				expect(r.died).toBe(false);
				expect(r.kneel).toBeLessThan(Infinity);
				expect(r.hearts).toBeLessThanOrEqual(HEARTS - 1);
			});
		}
	}

});

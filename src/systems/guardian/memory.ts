import type { GuardianMemory } from '@core/kingdom';
import type { GuardianDisposition, GuardianOutcome } from '@core/types';
import { KNEEL_GRACE, YIELD_SHARE, type GuardianForm } from './tuning';

/**
 * Pure rules for what the guardian remembers of the family and how a hit on it
 * is judged. index.ts applies them to `kingdom.guardians`.
 */

export function newMemory(): GuardianMemory {
	return { met: [], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'wary' };
}

/** Fill fields an older or hand-edited save may lack. */
export function normaliseMemory(m: Partial<GuardianMemory> | undefined): GuardianMemory {
	const base = newMemory();
	if (!m) return base;
	return {
		met: Array.isArray(m.met) ? m.met : base.met,
		fought: m.fought ?? 0,
		spared: m.spared ?? 0,
		slain: m.slain ?? 0,
		paid: m.paid ?? 0,
		gifted: m.gifted ?? false,
		lastOutcome: m.lastOutcome ?? null,
		disposition: m.disposition ?? dispositionFor({ lastOutcome: m.lastOutcome ?? null }),
	};
}

/**
 * How it greets the next heir. The last ending decides: spared (or let pass)
 * means friendly, slain means hostile (the fawn), never resolved means wary.
 */
export function dispositionFor(m: Pick<GuardianMemory, 'lastOutcome'>): GuardianDisposition {
	if (m.lastOutcome === 'spared' || m.lastOutcome === 'passed') return 'friendly';
	if (m.lastOutcome === 'slain') return 'hostile';
	return 'wary';
}

/**
 * The form a guardian takes for the next heir, or null when none comes. The
 * stag until an heir slays it; its fawn keeps the glade after that, for good.
 * A slain troll leaves the bridge empty for good.
 */
export function formFor(m: Pick<GuardianMemory, 'slain'>, guardianId = 'old-stag'): GuardianForm | null {
	if (guardianId === 'troll') return m.slain > 0 ? null : 'troll';
	return m.slain > 0 ? 'fawn' : 'old-stag';
}

/** Note that this generation met it. Idempotent per generation. */
export function recordMeeting(m: GuardianMemory, generation: number): void {
	if (!m.met.includes(generation)) m.met.push(generation);
}

/** Note how this generation's encounter ended. */
export function recordOutcome(m: GuardianMemory, outcome: GuardianOutcome): void {
	if (outcome === 'spared') m.spared++;
	else if (outcome === 'slain') m.slain++;
	m.lastOutcome = outcome;
	m.disposition = dispositionFor(m);
}

/** Whether a fight at this health should end in a kneel. Never at full health, even for a tiny max. */
export function shouldYield(health: number, maxHealth: number): boolean {
	return health < maxHealth && health <= maxHealth * YIELD_SHARE;
}

/**
 * What a landed hit does:
 * - `hurt`: an ordinary hit in the fight;
 * - `yield`: this hit brings it low, so it kneels instead of falling;
 * - `slay`: the deliberate strike on a kneeling guardian - a melee swing by the heir after the grace;
 * - `absorb`: anything else on a kneeling guardian (a stray spell, a combo's follow-through).
 */
export type HitVerdict = 'hurt' | 'yield' | 'slay' | 'absorb';

export function judgeHit(state: { kneeling: boolean; kneelTime: number }, healthAfter: number, maxHealth: number, attackerId: string): HitVerdict {
	if (state.kneeling) return state.kneelTime >= KNEEL_GRACE && attackerId === 'player' ? 'slay' : 'absorb';
	return healthAfter <= 0 || shouldYield(healthAfter, maxHealth) ? 'yield' : 'hurt';
}

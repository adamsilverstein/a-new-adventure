import type { GuardianMemory } from '@core/kingdom';
import type { GuardianDisposition, GuardianOutcome } from '@core/types';
import { LEAVES_NO_HEIR } from '../world/rooms/keepers';
import { GIFTS, KNEEL_GRACE, TOLLS, YIELD_SHARE, type GuardianForm } from './tuning';

/**
 * Pure rules for what the guardian remembers of the family and how a hit on it
 * is judged. index.ts applies them to `kingdom.guardians`.
 */

export function newMemory(): GuardianMemory {
	return { met: [], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'wary', deeds: [] };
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
		deeds: Array.isArray(m.deeds) ? m.deeds : [],
	};
}

/**
 * How it greets the next heir. The last ending decides: spared (or let pass)
 * means friendly, slain means hostile (the fawn); never resolved, or paid off, means wary.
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
	if (m.slain > 0 && LEAVES_NO_HEIR.has(guardianId)) return null;
	if (guardianId === 'troll') return 'troll';
	return m.slain > 0 ? 'fawn' : 'old-stag';
}

/** Note that this generation met it. Idempotent per generation. */
export function recordMeeting(m: GuardianMemory, generation: number): void {
	if (!m.met.includes(generation)) m.met.push(generation);
}

/** Note how this generation's encounter ended, and by whom when known. */
export function recordOutcome(m: GuardianMemory, outcome: GuardianOutcome, by?: { generation: number; heirName: string }): void {
	if (outcome === 'spared') m.spared++;
	else if (outcome === 'slain') m.slain++;
	else if (outcome === 'paid') m.paid++;
	m.lastOutcome = outcome;
	m.disposition = dispositionFor(m);
	if (by) (m.deeds ??= []).push({ generation: by.generation, heirName: by.heirName, outcome });
}

/**
 * Coins it asks of this heir at its post, or 0. The troll asks every heir
 * who hasn't befriended it (none, fled, died or paid last time); a spared
 * troll lets the family pass free, and a slain one asks nothing ever again.
 */
export function tollFor(m: Pick<GuardianMemory, 'lastOutcome' | 'slain'>, guardianId: string): number {
	const toll = TOLLS[guardianId] ?? 0;
	if (!toll || formFor(m, guardianId) === null || dispositionFor(m) === 'friendly') return 0;
	return toll;
}

/**
 * The item it gives this heir, or null. Once per kingdom, after two
 * generations of friendship: one heir spared it, a later one was let past.
 */
export function giftFor(m: Pick<GuardianMemory, 'gifted' | 'spared' | 'slain' | 'lastOutcome'>, guardianId: string): string | null {
	const gift = GIFTS[guardianId];
	if (!gift || m.gifted || m.slain > 0 || m.spared === 0 || m.lastOutcome !== 'passed') return null;
	return gift;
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

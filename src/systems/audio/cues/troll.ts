import type { CueDef } from '.';
import { GUARDIAN_CUES } from './guardian';
import { WORLD_CUES } from './world';

/** A stag cue played lower, as a heavier beast's stand-in. */
function lower(id: keyof typeof GUARDIAN_CUES, by: number): CueDef {
	const def: CueDef = GUARDIAN_CUES[id];
	return { ...def, play: (s, t, pitch, gain) => def.play(s, t, pitch * by, gain) };
}

/**
 * The bridge troll's cues (#271), so guardian/ can send the brief's ids now.
 * Placeholders: the stag's sounds pitched down, until the river sound pass
 * (#283) gives the troll its own. `plank-break` borrows the crash's splinters.
 */
export const TROLL_CUES = {
	'troll-heave': lower('guardian-paw', 0.7),
	'troll-slam': lower('guardian-crash', 0.75),
	'troll-grunt': lower('guardian-snort', 0.65),
	'troll-snort': lower('guardian-snort', 0.8),
	'troll-stuck': lower('guardian-crash', 1.1),
	'troll-sit': lower('guardian-kneel', 0.75),
	'troll-fall': lower('guardian-fall', 0.75),
	'plank-break': lower('guardian-crash', 1.3),
	// #278: the toll paid at the post, and the troll's laugh (spared, the gift). Placeholders too.
	'toll-coins': { ...WORLD_CUES.bank, play: (s, t, pitch, gain) => WORLD_CUES.bank.play(s, t, pitch * 0.8, gain * 0.8) },
	'troll-laugh': lower('guardian-call', 0.6),
} satisfies Record<string, CueDef>;

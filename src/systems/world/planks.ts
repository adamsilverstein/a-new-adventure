/** `block:break` causes whose sender plays its own break sound (guardian/'s slam plays `plank-break`, #300). */
const CAUSES_WITH_A_CUE: ReadonlySet<string> = new Set(['troll-slam']);

/** The cue world/ plays when a plank breaks, or null when the cause brings its own, so a break never sounds twice. */
export function plankBreakCue(cause: string): 'smash-log' | null {
	return CAUSES_WITH_A_CUE.has(cause) ? null : 'smash-log';
}

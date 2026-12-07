/**
 * How loud each recorded sample plays (#474), as a gain on the cue's own:
 * set so the cue sounds about as loud as its code-built version did. The
 * files peak at -1 dBFS (a take that would stand out sets its own `peak`), so this is where the levels live.
 * `tools/render-samples.mjs` measures both and prints the gain that matches.
 * `hit`, `smash-pot` and `jingle` sit 2 to 3 dB under that: matched, they pass
 * full scale at the loudest settings (#416). The crate, bramble, log, crunch,
 * wall and thud sit just under 0.99 by the same measurement.
 */
export const SAMPLE_GAIN = {
	swing: 0.22,
	hit: 0.75,
	'smash-crate': 0.83,
	'smash-stone': 0.85,
	'smash-bramble': 0.85,
	'smash-log': 0.85,
	crunch: 0.83,
	boom: 0.79,
	thud: 0.85,
	'smash-pot': 0.7,
	whoosh: 0.23,
	jingle: 0.8,
	'chest-open': 0.53,
	hurt: 0.36,
	'heirloom-chime': 0.17,
	door: 0.7,
} as const;

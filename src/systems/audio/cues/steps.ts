import type { CueDef } from '.';

/**
 * The heir's footsteps, one cue per kind of ground, each with a left and a
 * right foot. Low priority: they sit under every other sound.
 */
export const STEP_CUES = {
	/** Packed earth, the village's lanes: a dull thump and a short scuff. */
	'step-earth': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.25,
		priority: 'low',
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 112 * pitch, 58, 0.07, 0.068 * gain);
			s.noiseBurst(t, 0.055, 520 * pitch, 240 * pitch, 0.068 * gain, 1);
		},
		variants: [
			(s, t, pitch, gain) => {
				s.tone(t, 'sine', 98 * pitch, 52, 0.075, 0.084 * gain);
				s.noiseBurst(t, 0.06, 430 * pitch, 210 * pitch, 0.08 * gain, 1);
				s.ticks(t + 0.01, 2, 0.03, 900 * pitch, 1600 * pitch, 0.022 * gain);
			},
		],
	},
	/** The forest floor: a muffled thud under a rustle of dry leaves. */
	'step-leaf': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.25,
		priority: 'low',
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 96 * pitch, 54, 0.06, 0.076 * gain);
			s.noiseBurst(t, 0.11, 2400 * pitch, 1200 * pitch, 0.088 * gain, 0.8, 0.015);
			s.ticks(t + 0.005, 3, 0.06, 2500 * pitch, 5000 * pitch, 0.041 * gain);
		},
		variants: [
			(s, t, pitch, gain) => {
				s.tone(t, 'sine', 88 * pitch, 50, 0.065, 0.076 * gain);
				s.noiseBurst(t, 0.12, 1900 * pitch, 1000 * pitch, 0.093 * gain, 0.8, 0.02);
				s.ticks(t + 0.01, 2, 0.07, 2200 * pitch, 4200 * pitch, 0.041 * gain);
			},
		],
	},
	/** Shingle on the river's bank: small stones shifting underfoot. */
	'step-gravel': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.25,
		priority: 'low',
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 120 * pitch, 64, 0.05, 0.061 * gain);
			s.noiseBurst(t, 0.08, 1800 * pitch, 900 * pitch, 0.096 * gain, 1.2);
			s.ticks(t, 5, 0.07, 1500 * pitch, 3500 * pitch, 0.061 * gain);
		},
		variants: [
			(s, t, pitch, gain) => {
				s.tone(t, 'sine', 108 * pitch, 60, 0.055, 0.061 * gain);
				s.noiseBurst(t, 0.09, 1500 * pitch, 760 * pitch, 0.096 * gain, 1.2);
				s.ticks(t + 0.005, 4, 0.08, 1300 * pitch, 3000 * pitch, 0.068 * gain);
			},
		],
	},
	/** Flagstones, the castle's floors: a dry, short tap of a boot heel. */
	'step-stone': {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 0.25,
		priority: 'low',
		play(s, t, pitch, gain) {
			s.tone(t, 'triangle', 320 * pitch, 180 * pitch, 0.035, 0.054 * gain);
			s.tone(t, 'sine', 140 * pitch, 78, 0.05, 0.058 * gain);
			s.noiseBurst(t, 0.03, 1600 * pitch, 900 * pitch, 0.068 * gain, 2);
		},
		variants: [
			(s, t, pitch, gain) => {
				s.tone(t, 'triangle', 280 * pitch, 160 * pitch, 0.04, 0.054 * gain);
				s.tone(t, 'sine', 128 * pitch, 72, 0.055, 0.058 * gain);
				s.noiseBurst(t, 0.035, 1350 * pitch, 800 * pitch, 0.068 * gain, 2);
			},
		],
	},
} satisfies Record<string, CueDef>;

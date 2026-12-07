import type { CueDef } from '.';
import { SAMPLE_GAIN } from '../samples/gains';

/**
 * Things breaking and landing. One smash cue per material so a pot, a crate
 * and a bramble each answer the swing in their own voice; juice/ picks the
 * cue from the prop kind.
 */
export const IMPACT_CUES = {
	/** Terracotta: bright shards over a small body thump. */
	'smash-pot': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 1,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-pot', SAMPLE_GAIN['smash-pot'] * gain, pitch)) return;
			s.noiseBurst(t, 0.18, 3200 * pitch, 1100 * pitch, 0.75 * gain, 1.4);
			s.tone(t, 'sine', 190 * pitch, 60, 0.12, 0.8 * gain);
			for (let i = 0; i < 5; i++) {
				const hz = (1900 + s.random() * 2600) * pitch;
				s.tone(t + 0.004 + s.random() * 0.08, 'triangle', hz, hz * 0.97, 0.05 + s.random() * 0.07, 0.15 * gain);
			}
		},
	},
	/** Wood: a hollow knock and splinters. */
	'smash-crate': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.78,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-crate', SAMPLE_GAIN['smash-crate'] * gain, pitch)) return;
			s.tone(t, 'triangle', 230 * pitch, 120 * pitch, 0.12, 0.6 * gain);
			s.tone(t, 'sine', 110 * pitch, 50, 0.16, 0.55 * gain);
			s.noiseBurst(t, 0.15, 1000 * pitch, 450 * pitch, 0.45 * gain, 3);
			s.ticks(t + 0.01, 7, 0.14, 1800 * pitch, 3200 * pitch, 0.35 * gain);
		},
	},
	/** Masonry: a low crack and gravel. Smaller than `boom`. */
	'smash-stone': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.78,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-stone', SAMPLE_GAIN['smash-stone'] * gain, pitch)) return;
			s.noiseBurst(t, 0.3, 1300 * pitch, 220, 0.48 * gain, 1);
			s.tone(t, 'sine', 95 * pitch, 40, 0.25, 0.52 * gain);
			s.ticks(t + 0.04, 8, 0.3, 1300, 2800, 0.2 * gain);
		},
	},
	/** Dry thorns: a crackle of snaps and a leafy swish. */
	'smash-bramble': {
		bus: 'sfx',
		jitter: 0.1,
		maxLength: 0.56,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-bramble', SAMPLE_GAIN['smash-bramble'] * gain, pitch)) return;
			s.ticks(t, 11, 0.16, 3500 * pitch, 7000 * pitch, 1.1 * gain);
			s.noiseBurst(t, 0.22, 2600 * pitch, 1500 * pitch, 0.75 * gain, 0.7, 0.02);
			s.tone(t, 'triangle', 420 * pitch, 260 * pitch, 0.05, 0.6 * gain);
		},
	},
	/** Rotten wood: a soft, dull give and a crumble. */
	'smash-log': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.66,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-log', SAMPLE_GAIN['smash-log'] * gain, pitch)) return;
			s.tone(t, 'sine', 140 * pitch, 55, 0.2, 0.7 * gain);
			s.noiseBurst(t, 0.34, 600 * pitch, 180, 0.5 * gain, 1);
			s.ticks(t + 0.05, 6, 0.3, 700, 1500, 0.3 * gain);
		},
	},
	/** An enemy bursting: a crunch with a falling puff of air. */
	crunch: {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.5,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'crunch-1', SAMPLE_GAIN.crunch * gain, pitch)) return;
			s.noiseBurst(t, 0.2, 2600 * pitch, 500 * pitch, 0.504 * gain, 2);
			s.tone(t, 'sine', 150 * pitch, 45, 0.14, 0.504 * gain);
			s.noiseBurst(t + 0.035, 0.06, 4200 * pitch, 2000, 0.21 * gain, 6);
			s.noiseBurst(t + 0.05, 0.32, 1600 * pitch, 300, 0.21 * gain, 0.8, 0.04);
		},
		variants: [
			// Softer and lower, with a longer puff.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'crunch-2', SAMPLE_GAIN.crunch * gain, pitch)) return;
				s.noiseBurst(t, 0.22, 1800 * pitch, 360 * pitch, 0.554 * gain, 1.7);
				s.tone(t, 'sine', 130 * pitch, 42, 0.16, 0.521 * gain);
				s.noiseBurst(t + 0.04, 0.07, 2800 * pitch, 1400, 0.185 * gain, 5);
				s.noiseBurst(t + 0.06, 0.34, 1100 * pitch, 220, 0.252 * gain, 0.8, 0.05);
			},
			// Dry and brittle, with a few splinters.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'crunch-3', SAMPLE_GAIN.crunch * gain, pitch)) return;
				s.noiseBurst(t, 0.17, 3500 * pitch, 750 * pitch, 0.521 * gain, 2.3);
				s.tone(t, 'sine', 170 * pitch, 50, 0.12, 0.462 * gain);
				s.ticks(t + 0.02, 5, 0.12, 3000 * pitch, 5600 * pitch, 0.286 * gain);
				s.noiseBurst(t + 0.05, 0.28, 1900 * pitch, 380, 0.185 * gain, 0.9, 0.04);
			},
		],
	},
	/** A wall coming down: long low rubble, gravel raining after. */
	boom: {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 1.1,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'boom', SAMPLE_GAIN.boom * gain, pitch)) return;
			s.noiseBurst(t, 0.6, 1100 * pitch, 120, 0.488 * gain, 0.9);
			s.tone(t, 'sine', 80 * pitch, 30, 0.5, 0.525 * gain);
			s.ticks(t + 0.08, 14, 0.5, 1200, 3200, 0.165 * gain);
		},
	},
	/** A blow that lands but breaks nothing: a cracked wall chipped, a landing. */
	thud: {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.25,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'thud', SAMPLE_GAIN.thud * gain, pitch)) return;
			s.tone(t, 'triangle', 220 * pitch, 70, 0.1, 0.55 * gain);
			s.noiseBurst(t, 0.05, 1600 * pitch, 700, 0.3 * gain, 3);
		},
	},
} satisfies Record<string, CueDef>;

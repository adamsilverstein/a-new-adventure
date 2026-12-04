import type { CueDef } from '.';
import { SAMPLE_GAIN } from '../samples/gains';
import { semis } from './notes';

/** The heir's sword, hurts, enemy tells and the Ember spell. The Old Stag is in guardian.ts. */
export const COMBAT_CUES = {
	/** The sword cutting air: a short swell of band-passed noise. */
	swing: {
		bus: 'sfx',
		jitter: 0.1,
		maxLength: 0.32,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'swing-1', SAMPLE_GAIN.swing * gain, pitch)) return;
			s.noiseBurst(t, 0.14, 800 * pitch, 3200 * pitch, 0.85 * gain, 2.2, 0.035);
		},
		variants: [
			// The flat of the blade: lower and fuller.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'swing-2', SAMPLE_GAIN.swing * gain, pitch)) return;
				s.noiseBurst(t, 0.16, 520 * pitch, 2000 * pitch, 1.05 * gain, 1.8, 0.045);
			},
			// A quick thin cut, with the flick of the tip after it.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'swing-3', SAMPLE_GAIN.swing * gain, pitch)) return;
				s.noiseBurst(t, 0.12, 1000 * pitch, 4000 * pitch, 1.4 * gain, 2.6, 0.028);
				s.noiseBurst(t + 0.05, 0.07, 2600 * pitch, 1500 * pitch, 0.3 * gain, 1.5, 0.02);
			},
		],
	},
	/** The sword landing on an enemy: a punchy knock with a bright edge. */
	hit: {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.31,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'hit-1', SAMPLE_GAIN.hit * gain, pitch)) return;
			s.tone(t, 'sine', 200 * pitch, 65, 0.1, 0.7 * gain);
			s.noiseBurst(t, 0.06, 2400 * pitch, 900, 0.4 * gain, 2);
			s.tone(t, 'square', 1200 * pitch, 900 * pitch, 0.03, 0.08 * gain);
		},
		variants: [
			// A heavier blow on the body: lower and duller.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'hit-2', SAMPLE_GAIN.hit * gain, pitch)) return;
				s.tone(t, 'sine', 170 * pitch, 58, 0.12, 0.72 * gain);
				s.noiseBurst(t, 0.07, 1800 * pitch, 700, 0.42 * gain, 1.6);
				s.tone(t, 'triangle', 950 * pitch, 700 * pitch, 0.03, 0.1 * gain);
			},
			// A glancing crack: tighter and brighter, with a small second knock.
			(s, t, pitch, gain) => {
				if (s.sample(t, 'hit-3', SAMPLE_GAIN.hit * gain, pitch)) return;
				s.tone(t, 'sine', 235 * pitch, 80, 0.085, 0.74 * gain);
				s.noiseBurst(t, 0.05, 3000 * pitch, 1200, 0.5 * gain, 2.4);
				s.tone(t, 'square', 1450 * pitch, 1050 * pitch, 0.025, 0.07 * gain);
				s.noiseBurst(t + 0.022, 0.03, 2200 * pitch, 1400, 0.16 * gain, 3);
			},
		],
	},
	/** The dash: an airy swoosh with a little weight under it. */
	whoosh: {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.45,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'dash', SAMPLE_GAIN.whoosh * gain, pitch)) return;
			s.noiseBurst(t, 0.22, 500 * pitch, 2400 * pitch, 0.4 * gain, 1.3, 0.05);
			s.swell(t, 'sine', 120 * pitch, 70 * pitch, 0.04, 0.18, 0.2 * gain);
		},
	},
	/** The heir hurt: a falling sting with a sour second, so it never reads as a reward. */
	hurt: {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.48,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'hurt', SAMPLE_GAIN.hurt * gain, pitch)) return;
			s.tone(t, 'triangle', 520 * pitch, 260 * pitch, 0.22, 0.3 * gain);
			s.tone(t, 'triangle', 520 * semis(1) * pitch, 260 * semis(1) * pitch, 0.18, 0.18 * gain);
			s.tone(t, 'sine', 160 * pitch, 60, 0.18, 0.5 * gain);
			s.noiseBurst(t, 0.1, 1200, 400, 0.3 * gain, 2);
		},
	},
	/** A rusher winding up: a rising growl. */
	'rusher-tell': {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 0.6,
		play(s, t, pitch, gain) {
			const lp = s.lowpass(700 * pitch, 2);
			const throb = s.tremolo(t, t + 0.5, 18, 0.6);
			s.swell(t, 'sawtooth', 85 * pitch, 150 * pitch, 0.3, 0.48, 0.35 * gain, [lp, throb]);
			s.noiseBurst(t, 0.45, 300 * pitch, 900 * pitch, 0.12 * gain, 1.5, 0.3);
		},
	},
	/** A caster gathering a bolt: two beating sines rising in pitch. */
	'caster-tell': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 0.8,
		play(s, t, pitch, gain) {
			s.swell(t, 'sine', 420 * pitch, 1250 * pitch, 0.5, 0.62, 0.16 * gain);
			s.swell(t, 'sine', 426 * pitch, 1262 * pitch, 0.5, 0.62, 0.16 * gain);
			s.noiseBurst(t, 0.6, 3000 * pitch, 6000 * pitch, 0.05 * gain, 3, 0.5);
		},
	},
	/** The caster's bolt leaving: a quick falling zap. */
	'caster-shot': {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 0.3,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 1300 * pitch, 320 * pitch, 0.16, 0.3 * gain);
			s.tone(t, 'triangle', 650 * pitch, 160 * pitch, 0.14, 0.15 * gain);
		},
	},
	/**
	 * A swarm bunching up before it nips: wings beating fast, rising for
	 * about 0.7 s. enemies/ sends strength as the share of the swarm alive.
	 */
	'swarm-buzz': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.85,
		play(s, t, pitch, gain) {
			for (const [detune, rate] of [
				[1, 34],
				[1.013, 29],
				[0.987, 38],
			] as const) {
				const lp = s.lowpass(1400 * pitch, 3);
				const wings = s.tremolo(t, t + 0.72, rate, 0.85);
				s.swell(t, 'sawtooth', 150 * detune * pitch, 230 * detune * pitch, 0.5, 0.7, 0.12 * gain, [lp, wings]);
			}
		},
	},
	/** Ember leaving the hand: a fiery swoosh with a warm tone under it. */
	'ember-cast': {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 0.5,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.32, 400 * pitch, 1800 * pitch, 0.4 * gain, 1.2, 0.06);
			s.swell(t, 'triangle', 220 * pitch, 440 * pitch, 0.05, 0.28, 0.2 * gain);
			s.ticks(t + 0.05, 5, 0.22, 2500, 5000, 0.18 * gain);
		},
	},
	/** Ember striking: a low roar and crackle. */
	'ember-burn': {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.7,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.5, 700 * pitch, 250, 0.45 * gain, 0.8, 0.02);
			s.ticks(t, 12, 0.5, 2000, 6000, 0.25 * gain);
			s.tone(t, 'sine', 110 * pitch, 55, 0.3, 0.35 * gain);
		},
	},
} satisfies Record<string, CueDef>;

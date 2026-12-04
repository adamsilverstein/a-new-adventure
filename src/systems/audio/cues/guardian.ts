import type { CueDef } from '.';
import { semis } from './notes';

/**
 * The Old Stag (and its fawn) and the seal. guardian/ sends every one but
 * `guardian-call` as `fx:sound` at the moment it happens; audio/ plays the
 * call itself on `guardian:encountered`. Pitch is the stag's; the fawn uses
 * the same cues.
 */
export const GUARDIAN_CUES = {
	/** Meeting the Old Stag: a deep, throbbing bellow, rising then falling away. */
	'guardian-call': {
		bus: 'sfx',
		jitter: 0.03,
		maxLength: 1.7,
		minGap: 2,
		play(s, t, pitch, gain) {
			const lp = s.lowpass(650 * pitch, 3);
			const throb = s.tremolo(t, t + 1.4, 5.5, 0.35);
			const osc = s.swell(t, 'sawtooth', 105 * pitch, 105 * pitch, 0.35, 1.4, 0.4 * gain, [lp, throb]);
			osc.frequency.setValueAtTime(105 * pitch, t);
			osc.frequency.exponentialRampToValueAtTime(150 * pitch, t + 0.45);
			osc.frequency.exponentialRampToValueAtTime(82 * pitch, t + 1.4);
			s.swell(t, 'sine', 52 * pitch, 41 * pitch, 0.3, 1.4, 0.35 * gain);
			s.noiseBurst(t, 1.2, 400 * pitch, 200 * pitch, 0.12 * gain, 1, 0.3);
		},
	},
	/**
	 * The charge tell, the sound a player dodges by: two heavy hoof scrapes in
	 * the dirt, then a rising huff and growl that peaks as the charge leaves
	 * (about 0.6 s; the stag's tell is 0.9 s, the fawn's 0.65). Loud and low,
	 * so it cuts through drums and smashes and can't be mistaken for a rusher.
	 */
	'guardian-paw': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 0.9,
		play(s, t, pitch, gain) {
			for (const at of [0, 0.2]) {
				s.noiseBurst(t + at, 0.15, 1400 * pitch, 450 * pitch, 0.55 * gain, 1.4);
				s.tone(t + at, 'sine', 95 * pitch, 48, 0.14, 0.55 * gain);
				s.ticks(t + at + 0.02, 4, 0.1, 1500, 3000, 0.25 * gain);
			}
			s.noiseBurst(t + 0.34, 0.32, 450 * pitch, 1500 * pitch, 0.4 * gain, 1.6, 0.2);
			const lp = s.lowpass(700 * pitch, 2);
			const growl = s.tremolo(t + 0.3, t + 0.66, 22, 0.5);
			s.swell(t + 0.3, 'sawtooth', 85 * pitch, 140 * pitch, 0.28, 0.36, 0.4 * gain, [lp, growl]);
		},
	},
	/** The sweep tell: a sharp nasal snort and the rattle of antlers lowering. */
	'guardian-snort': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.6,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.2, 1100 * pitch, 650 * pitch, 1.4 * gain, 1.6, 0.012);
			s.noiseBurst(t + 0.02, 0.12, 300 * pitch, 200 * pitch, 0.8 * gain, 1.2);
			s.tone(t, 'sine', 140 * pitch, 90, 0.12, 0.3 * gain);
			s.ticks(t + 0.15, 6, 0.25, 1800, 3600, 0.5 * gain);
		},
	},
	/** A charge ending against a tree or the glade's edge: a heavy wooden crash and splinters. */
	'guardian-crash': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.9,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 90 * pitch, 32, 0.45, 0.46 * gain);
			s.tone(t, 'triangle', 200 * pitch, 95 * pitch, 0.16, 0.32 * gain);
			s.noiseBurst(t, 0.5, 900 * pitch, 160, 0.41 * gain, 0.9);
			s.ticks(t + 0.02, 12, 0.35, 1600, 3600, 0.21 * gain);
		},
	},
	/**
	 * The stag brought low and kneeling: the moment the spare or slay choice
	 * opens. A soft fall to its knees, a long breath out, and two low tines
	 * falling a minor third, so it reads as mercy asked for, not a kill.
	 */
	'guardian-kneel': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2.6,
		minGap: 2,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 120 * pitch, 50, 0.25, 0.5 * gain);
			s.noiseBurst(t, 0.18, 700 * pitch, 300, 0.3 * gain, 1);
			s.noiseBurst(t + 0.15, 1.0, 550, 280, 0.14 * gain, 0.8, 0.35);
			s.tine(t + 0.3, 392 * pitch, 0.22 * gain, 1.8);
			s.tine(t + 0.65, 392 * semis(-3) * pitch, 0.22 * gain, 1.9);
		},
	},
	/** The killing blow: a heavy body falling, a low groan sinking away, and one dark tine. */
	'guardian-fall': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2.6,
		minGap: 2,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 75 * pitch, 28, 0.6, 0.5 * gain);
			s.noiseBurst(t, 0.6, 700 * pitch, 120, 0.4 * gain, 0.8);
			s.tone(t + 0.25, 'sine', 70 * pitch, 30, 0.5, 0.35 * gain);
			const lp = s.lowpass(500 * pitch, 2);
			s.swell(t + 0.1, 'sawtooth', 120 * pitch, 60 * pitch, 0.15, 1.3, 0.25 * gain, [lp]);
			s.tine(t + 0.7, 294 * semis(-1) * pitch, 0.16 * gain, 1.8);
		},
	},
	/** The seal's face cracking: stone splitting and a thin rising shimmer of the light behind it. */
	'seal-crack': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 1.0,
		minGap: 1,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.08, 3800, 2500, 0.5 * gain, 3);
			s.ticks(t + 0.02, 14, 0.5, 1500, 4500, 0.3 * gain);
			s.tone(t, 'sine', 110 * pitch, 45, 0.3, 0.45 * gain);
			s.swell(t + 0.05, 'sine', 600 * pitch, 1800 * pitch, 0.55, 0.75, 0.08 * gain);
			s.swell(t + 0.05, 'sine', 606 * pitch, 1818 * pitch, 0.55, 0.75, 0.08 * gain);
		},
	},
} satisfies Record<string, CueDef>;

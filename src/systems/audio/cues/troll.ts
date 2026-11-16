import type { CueDef } from '.';
import type { Synth } from '../synth';
import { splash, bubble } from '../water';

/** A vowel's formants for a throat far bigger than a person's: [Hz, Q, gain]. */
type Formants = readonly (readonly [number, number, number])[];
/** "Uh": a grunt, a heave. */
const UH: Formants = [
	[420, 5, 1],
	[900, 7, 0.45],
	[2100, 9, 0.12],
];
/** "Oh": a laugh, a satisfied hum. */
const OH: Formants = [
	[360, 5, 1],
	[680, 7, 0.5],
	[2300, 10, 0.08],
];

/**
 * A troll's voice: a low buzzing throat (a sawtooth with a little roughness)
 * shaped by a vowel's formants, its pitch sliding `from` to `to` Hz, with a
 * breath of noise under it.
 */
function voice(s: Synth, t: number, from: number, to: number, attack: number, dur: number, gain: number, vowel: Formants, breath = 0.3): void {
	const ac = s.ac;
	const osc = ac.createOscillator();
	osc.type = 'sawtooth';
	osc.frequency.setValueAtTime(from, t);
	osc.frequency.exponentialRampToValueAtTime(to, t + dur);
	// Roughness: the throat's pitch wobbles fast and unevenly, like a growl.
	const rough = ac.createOscillator();
	rough.frequency.value = 23;
	const depth = ac.createGain();
	depth.gain.value = from * 0.04;
	rough.connect(depth).connect(osc.frequency);
	const env = ac.createGain();
	env.gain.setValueAtTime(0.0001, t);
	env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
	env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	env.connect(s.out);
	for (const [hz, q, g] of vowel) {
		const bp = ac.createBiquadFilter();
		bp.type = 'bandpass';
		bp.frequency.value = hz;
		bp.Q.value = q;
		const level = ac.createGain();
		level.gain.value = g * 3;
		osc.connect(bp).connect(level).connect(env);
	}
	s.schedule(osc, t, t + dur + 0.02);
	s.schedule(rough, t, t + dur + 0.02);
	if (breath > 0) s.noiseBurst(t, dur * 0.9, vowel[0]![0] * 1.6, vowel[0]![0], gain * breath, 1.2, attack);
}

/** Wood under load: a slow, grainy creak, low for the planks and the club's haft. */
function creak(s: Synth, t: number, hz: number, dur: number, gain: number): void {
	const bp = s.ac.createBiquadFilter();
	bp.type = 'bandpass';
	bp.frequency.value = hz * 5;
	bp.Q.value = 5;
	const grain = s.tremolo(t, t + dur, 19, 0.75);
	s.swell(t, 'sawtooth', hz, hz * 0.85, dur * 0.3, dur, gain, [bp, grain]);
}

/**
 * The bridge troll's cues (#271, given their own sounds in #283). A huge,
 * slow, wet-voiced creature on an old wooden deck over moving water: its
 * voice is a buzzing throat through big formants, its club is wood on
 * wood, and what falls goes into the river below. The brief lists every
 * id, and `catalogue.test.ts` checks them all.
 */
export const TROLL_CUES = {
	/** The slam's 1 s tell: the club heaved up, its haft creaking, over a long straining growl rising. */
	'troll-heave': {
		bus: 'sfx',
		jitter: 0.03,
		maxLength: 1.3,
		play(s, t, pitch, gain) {
			voice(s, t, 58 * pitch, 82 * pitch, 0.5, 1.0, 0.7 * gain, UH, 0.35);
			creak(s, t + 0.1, 70 * pitch, 0.7, 0.25 * gain);
			s.noiseBurst(t + 0.2, 0.75, 500, 1300, 0.17 * gain, 0.8, 0.5);
		},
	},
	/** The club landing on the deck: a deep boom, the crack of the planks, a rattle, and the water under the bridge slapping up. */
	'troll-slam': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 1.6,
		minGap: 0.2,
		wet: 0.12,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 95 * pitch, 32, 0.7, 0.52 * gain);
			s.tone(t, 'sine', 190 * pitch, 70, 0.25, 0.21 * gain);
			s.noiseBurst(t, 0.12, 2200 * pitch, 600, 0.45 * gain, 1.4, 0.002);
			s.noiseBurst(t, 0.6, 500, 120, 0.28 * gain, 0.8);
			s.ticks(t + 0.02, 18, 0.45, 300, 1600, 0.21 * gain);
			splash(s, t + 0.09, 0.35, 0.24 * gain);
		},
	},
	/** The lob's tell: a short, effortful grunt and the scrape of a boulder lifted. */
	'troll-grunt': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.9,
		play(s, t, pitch, gain) {
			voice(s, t, 74 * pitch, 60 * pitch, 0.06, 0.5, 0.75 * gain, UH, 0.4);
			s.ticks(t + 0.1, 12, 0.45, 250, 900, 0.28 * gain);
			s.noiseBurst(t + 0.1, 0.5, 600, 300, 0.15 * gain, 1.5, 0.15);
		},
	},
	/** The sweep's tell: a wet snort through big nostrils, fluttering, and a short growl under it. */
	'troll-snort': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 0.7,
		play(s, t, pitch, gain) {
			const flutter = s.tremolo(t, t + 0.3, 31, 0.8);
			const nose = s.ac.createBiquadFilter();
			nose.type = 'bandpass';
			nose.frequency.setValueAtTime(1100 * pitch, t);
			nose.frequency.exponentialRampToValueAtTime(450 * pitch, t + 0.28);
			nose.Q.value = 1.6;
			s.swell(t, 'sawtooth', 48 * pitch, 40 * pitch, 0.015, 0.3, 0.15 * gain, [nose, flutter]);
			s.noiseBurst(t, 0.3, 1400 * pitch, 500 * pitch, 0.69 * gain, 1.3, 0.012);
			voice(s, t + 0.08, 66 * pitch, 55 * pitch, 0.05, 0.4, 0.5 * gain, UH, 0);
		},
	},
	/** A missed slam stuck in the deck: the haft groaning as it's wrenched at, splinters, and an annoyed grunt. */
	'troll-stuck': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 1.5,
		play(s, t, pitch, gain) {
			creak(s, t, 85 * pitch, 0.6, 0.48 * gain);
			creak(s, t + 0.55, 72 * pitch, 0.6, 0.42 * gain);
			s.ticks(t + 0.1, 10, 0.9, 900, 3000, 0.29 * gain);
			voice(s, t + 0.35, 70 * pitch, 62 * pitch, 0.08, 0.55, 0.67 * gain, UH, 0.3);
		},
	},
	/**
	 * The troll yields and sits (spare or slay opens): the deck taking its
	 * weight, a long grumbling breath out, and two low notes on the guitar
	 * falling a minor third, as the stag's tines did.
	 */
	'troll-sit': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3,
		minGap: 2,
		strings: true,
		wet: 0.2,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 75 * pitch, 34, 0.45, 0.6 * gain);
			s.noiseBurst(t, 0.2, 700, 250, 0.3 * gain, 1);
			creak(s, t + 0.05, 60 * pitch, 0.6, 0.18 * gain);
			voice(s, t + 0.35, 62 * pitch, 48 * pitch, 0.3, 1.5, 0.35 * gain, OH, 0.6);
			s.pluck(t + 0.5, 'nylon', 196 * pitch, 0.16 * gain, { vel: 0.6, damp: 1.4 });
			s.pluck(t + 0.95, 'nylon', 164.81 * pitch, 0.16 * gain, { vel: 0.55, damp: 1.5 });
		},
	},
	/**
	 * The killing blow: the troll going down on the deck with a crash, water
	 * thrown up from the river under it, a sinking groan, and one dark low
	 * note on the guitar.
	 */
	'troll-fall': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3.4,
		minGap: 2,
		strings: true,
		wet: 0.2,
		play(s, t, pitch, gain) {
			voice(s, t, 64 * pitch, 40 * pitch, 0.1, 1.4, 0.25 * gain, OH, 0.4);
			s.tone(t + 0.3, 'sine', 70 * pitch, 26, 0.9, 0.47 * gain);
			s.noiseBurst(t + 0.3, 0.5, 1600, 200, 0.28 * gain, 1);
			s.ticks(t + 0.32, 20, 0.6, 300, 2200, 0.18 * gain);
			splash(s, t + 0.42, 0.7, 0.25 * gain);
			s.pluck(t + 0.9, 'nylon', 110 * pitch, 0.13 * gain, { vel: 0.5, damp: 2 });
		},
	},
	/** A slow, low laugh: four "hoh"s, each a little lower. */
	'troll-laugh': {
		bus: 'sfx',
		jitter: 0.03,
		maxLength: 1.4,
		minGap: 1.5,
		play(s, t, pitch, gain) {
			for (let i = 0; i < 4; i++) voice(s, t + i * 0.22, (92 - i * 5) * pitch, (80 - i * 5) * pitch, 0.03, 0.2, (0.55 - i * 0.06) * gain, OH, 0.5);
		},
	},
	/** The toll paid: coins counted out one by one into a big palm, the pouch closing, and a satisfied low hum. */
	'toll-coins': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 1.8,
		minGap: 1,
		play(s, t, pitch, gain) {
			[0, 0.11, 0.2, 0.31, 0.38].forEach((at, i) => {
				const hz = (1180 + ((i * 263) % 400)) * pitch;
				s.tone(t + at, 'triangle', hz, hz, 0.18, 0.22 * gain);
				s.tone(t + at + 0.01, 'sine', hz * 2.4, hz * 2.4, 0.12, 0.07 * gain);
			});
			s.noiseBurst(t + 0.55, 0.12, 900, 400, 0.4 * gain, 1.2);
			s.tone(t + 0.55, 'sine', 140, 80, 0.15, 0.3 * gain);
			voice(s, t + 0.75, 70 * pitch, 66 * pitch, 0.15, 0.85, 0.35 * gain, OH, 0.2);
		},
	},
	/** A weak plank giving way under the slam: a sharp crack, splinters, and the pieces dropping into the river. */
	'plank-break': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 1.5,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.06, 3200 * pitch, 1500, 0.92 * gain, 2, 0.001);
			s.tone(t, 'sine', 160 * pitch, 70, 0.2, 0.46 * gain);
			s.ticks(t + 0.01, 22, 0.35, 1200, 4800, 0.42 * gain);
			creak(s, t + 0.02, 110 * pitch, 0.25, 0.2 * gain);
			splash(s, t + 0.4, 0.3, 0.4 * gain);
			splash(s, t + 0.55, 0.25, 0.29 * gain);
		},
	},
	/**
	 * The river seal's crack beat: the stone splitting, as at every seal, but
	 * with the river rushing into the gap and bubbling up through it under
	 * the thin rising shimmer.
	 */
	'river-seal-crack': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 1.4,
		minGap: 1,
		wet: 0.15,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.08, 3800, 2500, 0.5 * gain, 3);
			s.ticks(t + 0.02, 14, 0.5, 1500, 4500, 0.3 * gain);
			s.tone(t, 'sine', 110 * pitch, 45, 0.3, 0.45 * gain);
			s.noiseBurst(t + 0.1, 0.9, 300, 900, 0.3 * gain, 0.7, 0.35);
			for (let i = 0; i < 10; i++) bubble(s, t + 0.2 + i * 0.07 + s.random() * 0.05, (500 + s.random() * 900) * pitch, 0.06 * gain, 0.05);
			s.swell(t + 0.05, 'sine', 600 * pitch, 1800 * pitch, 0.55, 0.75, 0.08 * gain);
			s.swell(t + 0.05, 'sine', 606 * pitch, 1818 * pitch, 0.55, 0.75, 0.08 * gain);
		},
	},
} satisfies Record<string, CueDef>;

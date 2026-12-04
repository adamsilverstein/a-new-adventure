import type { CueDef } from '.';
import type { Synth } from '../synth';
import { SAMPLE_GAIN } from '../samples/gains';
import { C5, semis } from './notes';

/**
 * The heirloom motif, in semitones from the key's tonic with start times:
 * sol, mi, la, sol, then up to the high do. Sol-mi-la is the childhood
 * chant, so it reads as a lullaby handed down rather than a reward fanfare.
 */
export const CHIME_MOTIF: readonly { at: number; note: number }[] = [
	{ at: 0, note: 7 },
	{ at: 0.18, note: 4 },
	{ at: 0.36, note: 9 },
	{ at: 0.58, note: 7 },
	{ at: 0.92, note: 12 },
];

/** Generations before the key comes back round: the whole circle of fifths. */
export const CHIME_CYCLE = 12;

/**
 * Semitones from C for `generation`'s key. Each heir is a fifth from their
 * parent (C, G, D, A...), folded to within a fifth of C so the music box
 * never leaves its range, and generation 13 is back in C.
 */
export function chimeKey(generation: number): number {
	const step = (((Math.max(1, Math.floor(generation)) - 1) % CHIME_CYCLE) * 7) % 12;
	return step > 6 ? step - 12 : step;
}

/** The cimbalom strikes the chime is played from (#474). */
const CIMBALOM = ['cimbalom-ab2', 'cimbalom-f3', 'cimbalom-c4'] as const;
/** The cimbalom motif sits an octave under the music box's: middle C is the tonic in generation 1. */
const CIMBALOM_TONIC = 60;

/**
 * The motif on the cimbalom: each note a recorded strike, pitched to the
 * generation's key (`pitch`), landing on a low fifth. False until the strikes
 * have loaded.
 */
function cimbalomChime(s: Synth, t: number, pitch: number, gain: number): boolean {
	const key = CIMBALOM_TONIC + 12 * Math.log2(pitch);
	const g = SAMPLE_GAIN['heirloom-chime'] * gain;
	const [first, ...rest] = CHIME_MOTIF;
	if (!s.note(t + first!.at, CIMBALOM, key + first!.note, g)) return false;
	for (const { at, note } of rest) s.note(t + at, CIMBALOM, key + note, (note === 12 ? 1.15 : 1) * g);
	const end = CHIME_MOTIF[CHIME_MOTIF.length - 1]!.at;
	s.note(t + end, CIMBALOM, key - 12, 0.6 * g);
	s.note(t + end + 0.03, CIMBALOM, key - 5, 0.5 * g);
	return true;
}

export const CHIME_CUES = {
	/**
	 * The family's signature: a music-box motif in this generation's key,
	 * played when something an ancestor left is found or recognised.
	 */
	'heirloom-chime': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3.6,
		minGap: 2.5,
		keyed: true,
		// It rings out in the same hall as the music (#262).
		wet: 0.3,
		play(s, t, pitch, gain) {
			if (cimbalomChime(s, t, pitch, gain)) return;
			const hz = (n: number) => C5 * semis(n) * pitch;
			for (const { at, note } of CHIME_MOTIF) s.tine(t + at, hz(note), 0.2 * gain, at < 0.9 ? 1.4 : 2.4);
			const end = CHIME_MOTIF[CHIME_MOTIF.length - 1]!.at;
			// The last note lands on a soft low fifth and a breath of pad, and an octave shimmer above.
			s.tine(t + end, hz(-12), 0.1 * gain, 2.4);
			s.tine(t + end + 0.03, hz(-5), 0.08 * gain, 2.2);
			s.tine(t + end + 0.12, hz(24), 0.035 * gain, 1.2);
			s.swell(t + end - 0.2, 'sine', hz(-12), hz(-12), 0.5, 2.4, 0.06 * gain);
			s.swell(t + end - 0.2, 'sine', hz(-8), hz(-8), 0.6, 2.3, 0.035 * gain);
		},
	},
	/**
	 * The seal breaking: rubble, then the chime's tines rising across two
	 * octaves over a swelling chord, as if the whole line of heirs answered.
	 */
	'seal-break': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3.6,
		minGap: 3,
		keyed: true,
		wet: 0.3,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.noiseBurst(t, 0.8, 900, 100, 0.5 * gain, 0.8);
			s.tone(t, 'sine', 70, 28, 0.7, 0.6 * gain);
			[-12, -5, 0, 4, 7, 12, 16, 19, 24].forEach((n, i) => s.tine(t + 0.3 + i * 0.09, hz(n), 0.11 * gain, 2));
			for (const n of [-12, -5, 4]) s.swell(t + 0.2, 'sine', hz(n), hz(n), 0.9, 2.8, 0.05 * gain);
			s.noiseBurst(t + 0.2, 1.6, 5000, 9000, 0.04 * gain, 1, 0.8);
		},
	},
} satisfies Record<string, CueDef>;

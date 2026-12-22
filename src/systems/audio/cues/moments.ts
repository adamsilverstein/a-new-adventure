import type { CueDef } from '.';
import { musicSamplesReady, playSampled } from '../music/sampled';
import type { Synth } from '../synth';
import { C5, semis } from './notes';

/**
 * The run's story beats (#219): the heir falling, the next heir's card, a
 * room won, a heart back. Since #262 they're played on the music's guitars,
 * in the generation's key and sent well into the hall, so they sound like
 * the band answering rather than a separate sound effect.
 */
/** Level of the recorded `fallen` (#474), set so it is as loud as the code-built one (`render-guests.mjs`). */
const FALLEN_GAIN = 0.185;

/**
 * The death sting on the music's recorded instruments (#474, D49): the heirloom motif slowed, an octave
 * down, on the clarinet, its last three notes bent into freygish (fa, re flat, do) with a sob, landing on
 * a low open fifth on the guitar and a faint high violin. False until every instrument has loaded.
 */
function recordedFallen(s: Synth, t: number, pitch: number, gain: number): boolean {
	if (!musicSamplesReady(s.ac)) return false;
	const tonic = 60 + 12 * Math.log2(pitch);
	const g = FALLEN_GAIN * gain;
	playSampled(s, 'clarinet', t, tonic + 7, 0.42, 0.85 * g, { scoop: 0.7 });
	playSampled(s, 'clarinet', t + 0.4, tonic + 4, 0.42, 0.8 * g);
	playSampled(s, 'clarinet', t + 0.8, tonic + 5, 0.47, 0.9 * g, { scoop: 0.4 });
	playSampled(s, 'clarinet', t + 1.25, tonic + 1, 0.58, 0.9 * g, { sob: 1 });
	playSampled(s, 'clarinet', t + 1.85, tonic, 1.4, g, { vib: 0.2, sob: 1.5 });
	// The guitar under the first note and the flat second, then the open fifth rolled under the last.
	playSampled(s, 'guitar', t, tonic - 12, 0.6, 0.6 * g, {}, 0.4);
	playSampled(s, 'guitar', t + 1.25, tonic - 11, 0.4, 0.6 * g, {}, 0.2);
	[-12, -5, 0].forEach((n, i) => playSampled(s, 'guitar', t + 1.85 + i * 0.05, tonic + n, 0.9, (0.9 - i * 0.15) * g, {}, 0.5));
	playSampled(s, 'violin', t + 2, tonic + 19, 1.3, 0.25 * g, { vib: 0.12 });
	return true;
}

export const MOMENT_CUES = {
	/**
	 * The heir falling, after the hurt sting: the heirloom motif slowed, an
	 * octave down and in minor on the nylon guitar, settling on a low minor
	 * chord swelling in under it. On the clarinet and guitar once the music's
	 * recorded instruments have loaded (`recordedFallen`).
	 */
	fallen: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3.8,
		minGap: 3,
		keyed: true,
		strings: true,
		wet: 0.35,
		band: true,
		play(s, t, pitch, gain) {
			if (recordedFallen(s, t, pitch, gain)) return;
			const hz = (n: number) => (C5 / 2) * semis(n) * pitch;
			[
				{ at: 0, note: 7 },
				{ at: 0.4, note: 3 },
				{ at: 0.8, note: 5 },
				{ at: 1.25, note: 2 },
				{ at: 1.8, note: 0 },
			].forEach(({ at, note }) => s.pluck(t + at, 'nylon', hz(note), 0.21 * gain, { vel: 0.7, damp: at < 1.7 ? 0.9 : 1.6 }));
			s.pluck(t + 1.4, 'swell', hz(-12), 0.15 * gain, { vel: 0.5, swell: 0.6, damp: 1.6 });
			s.pluck(t + 1.4, 'swell', hz(-9), 0.11 * gain, { vel: 0.5, swell: 0.7, damp: 1.6 });
		},
	},
	/** The generation card: do-mi-sol-do picked up the strings, a twelve-string shimmer on top and a warm chord swelling under, like a page turning to dawn. */
	'new-heir': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3,
		minGap: 2,
		keyed: true,
		strings: true,
		wet: 0.35,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			[-12, -8, -5, 0].forEach((n, i) => s.pluck(t + i * 0.15, 'nylon', hz(n), 0.15 * gain, { vel: 0.8, damp: 2 - i * 0.15 }));
			s.pluck(t + 0.5, 'twelve', hz(12), 0.08 * gain, { vel: 0.7, damp: 1.6 });
			for (const n of [-24, -17]) s.pluck(t + 0.3, 'swell', hz(n), 0.09 * gain, { vel: 0.5, swell: 0.6, damp: 1.7 });
		},
	},
	/** The last enemy in a room down: two soft toms falling away, then sol resolving up to do on the guitar over a low do. */
	'room-clear': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2.2,
		minGap: 2,
		keyed: true,
		strings: true,
		wet: 0.3,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.tone(t, 'sine', 180, 115, 0.22, 0.22 * gain);
			s.tone(t + 0.16, 'sine', 150, 95, 0.26, 0.16 * gain);
			s.pluck(t + 0.3, 'nylon', hz(-5), 0.17 * gain, { vel: 0.75, damp: 0.5 });
			s.pluck(t + 0.55, 'nylon', hz(0), 0.19 * gain, { vel: 0.85, damp: 1.1 });
			s.pluck(t + 0.55, 'nylon', hz(-24), 0.12 * gain, { vel: 0.6, damp: 1.1 });
		},
	},
	/** A heart back: a warm rising fifth picked low, under three high twelve-string notes climbing. */
	heal: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 1.6,
		minGap: 0.3,
		keyed: true,
		strings: true,
		wet: 0.25,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.pluck(t, 'nylon', hz(-12), 0.13 * gain, { vel: 0.7, damp: 0.9 });
			s.pluck(t + 0.08, 'nylon', hz(-5), 0.12 * gain, { vel: 0.7, damp: 0.85 });
			[0, 4, 7].forEach((n, i) => s.pluck(t + 0.14 + i * 0.09, 'twelve', hz(n), 0.1 * gain, { vel: 0.8, damp: 0.75 - i * 0.1 }));
		},
	},
} satisfies Record<string, CueDef>;

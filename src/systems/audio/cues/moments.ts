import type { CueDef } from '.';
import { C5, semis } from './notes';

/**
 * The run's story beats (#219): the heir falling, the next heir's card, a
 * room won, a heart back. All on the music box and in the generation's key,
 * so they sit inside the music like the heirloom chime.
 */
export const MOMENT_CUES = {
	/**
	 * The heir falling, after the hurt sting: the heirloom motif slowed, an
	 * octave down and in minor, settling on a low minor third.
	 */
	fallen: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3.8,
		minGap: 3,
		keyed: true,
		play(s, t, pitch, gain) {
			const hz = (n: number) => (C5 / 2) * semis(n) * pitch;
			[
				{ at: 0, note: 7 },
				{ at: 0.34, note: 3 },
				{ at: 0.68, note: 5 },
				{ at: 1.08, note: 2 },
				{ at: 1.6, note: 0 },
			].forEach(({ at, note }) => s.tine(t + at, hz(note), 0.22 * gain, at < 1.5 ? 1.5 : 2.2));
			s.swell(t + 1.4, 'sine', hz(-12), hz(-12), 0.5, 2.2, 0.08 * gain);
			s.swell(t + 1.4, 'sine', hz(-9), hz(-9), 0.6, 2.1, 0.05 * gain);
		},
	},
	/** The generation card: do-mi-sol-do rising quickly, a high shimmer and a warm major chord, like a page turning to dawn. */
	'new-heir': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 3,
		minGap: 2,
		keyed: true,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			[0, 4, 7, 12].forEach((n, i) => s.tine(t + i * 0.13, hz(n), 0.18 * gain, i < 3 ? 1.2 : 2.2));
			s.tine(t + 0.45, hz(24), 0.04 * gain, 1.2);
			for (const n of [-12, -8, -5]) s.swell(t + 0.3, 'sine', hz(n), hz(n), 0.5, 2.4, 0.045 * gain);
		},
	},
	/** The last enemy in a room down: two soft toms falling away, then sol resolving up to do. */
	'room-clear': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2.2,
		minGap: 2,
		keyed: true,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.tone(t, 'sine', 180, 115, 0.22, 0.22 * gain);
			s.tone(t + 0.16, 'sine', 150, 95, 0.26, 0.16 * gain);
			s.tine(t + 0.3, hz(7), 0.16 * gain, 1.2);
			s.tine(t + 0.52, hz(12), 0.2 * gain, 1.6);
			s.swell(t + 0.45, 'sine', hz(-12), hz(-12), 0.3, 1.6, 0.05 * gain);
		},
	},
	/** A heart back: a warm rising fifth under three small tines climbing. */
	heal: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 1.4,
		minGap: 0.3,
		keyed: true,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.swell(t, 'sine', hz(-12), hz(-5), 0.15, 0.9, 0.12 * gain);
			s.swell(t, 'triangle', hz(0), hz(7), 0.15, 0.7, 0.06 * gain, [s.lowpass(2500)]);
			[12, 16, 19].forEach((n, i) => s.tine(t + 0.12 + i * 0.09, hz(n), 0.12 * gain, 0.9));
		},
	},
} satisfies Record<string, CueDef>;

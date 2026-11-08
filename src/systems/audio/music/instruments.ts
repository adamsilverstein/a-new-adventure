import type { Synth } from '../synth';
import type { NoteEvent } from './score';

/**
 * The storybook band, played on struck wood and metal so it sounds like real
 * instruments rather than synths (D48, #255): a marimba for the waltz, the
 * arpeggio and the bass, an mbira for the tune, a soft bowed bed under them,
 * a frame drum, a tom and a shaker. Each plays one note into a Synth whose
 * `out` is its stem; a small wooden room (music/index.ts) sits over the mix.
 *
 * Bars and tines are modal: a few sine partials at the instrument's own,
 * mostly inharmonic ratios, the higher ones dying faster, plus a short noise
 * strike. Velocity brightens the strike, as a harder mallet or thumb would.
 */

interface Mode {
	/** Frequency as a multiple of the fundamental. */
	ratio: number;
	/** Gain relative to the fundamental, at full velocity. */
	gain: number;
	/** Decay as a share of the fundamental's. */
	decay: number;
	/** How much velocity brightens this mode: 0 = not at all, 1 = scales with velocity. */
	bright: number;
}

/** A tuned marimba bar: the 4th and 10th harmonics are tuned into the bar, so it rings rounder than a plain inharmonic bar. */
const MARIMBA: Mode[] = [
	{ ratio: 1, gain: 1, decay: 1, bright: 0 },
	{ ratio: 3.93, gain: 0.32, decay: 0.32, bright: 0.8 },
	{ ratio: 9.24, gain: 0.08, decay: 0.12, bright: 1 },
];

/** An mbira tine: a strong fundamental, an octave-ish partial from the tine's root, and a high clang that dies at once. */
const MBIRA: Mode[] = [
	{ ratio: 1, gain: 1, decay: 1, bright: 0 },
	{ ratio: 2.01, gain: 0.12, decay: 0.45, bright: 0.4 },
	{ ratio: 5.93, gain: 0.2, decay: 0.09, bright: 1 },
	{ ratio: 13.3, gain: 0.05, decay: 0.03, bright: 1 },
];

function modes(s: Synth, t: number, hz: number, gain: number, decay: number, vel: number, set: Mode[]): void {
	// Partials past about 12 kHz only add fizz.
	for (const m of set) {
		const f = hz * m.ratio;
		if (f > 12000) continue;
		const g = gain * m.gain * (1 - m.bright + m.bright * vel);
		if (g < 0.0005) continue;
		s.tone(t, 'sine', f, f, Math.max(0.05, decay * m.decay), g);
	}
}

/** Low bars ring for a couple of seconds, high ones for well under one, as on a real marimba. */
function barDecay(hz: number): number {
	return Math.min(2.4, Math.max(0.45, 1.1 * Math.pow(440 / hz, 0.6)));
}

/** A marimba note: the bar's modes and a soft mallet knock. */
export function marimba(s: Synth, t: number, hz: number, vel: number, gain = 0.1): void {
	const g = gain * (0.55 + 0.45 * vel);
	modes(s, t, hz, g, barDecay(hz), vel, MARIMBA);
	// Yarn mallet on rosewood: a short, dull knock under the note.
	s.noiseBurst(t, 0.018, Math.min(2600, hz * 3), Math.min(1800, hz * 2), g * 0.25 * vel, 1.2, 0.002);
}

/** An mbira note: the tine's modes, a thumb click, and the bottle-cap buzz that gives the instrument its shimmer. */
export function mbira(s: Synth, t: number, hz: number, vel: number, dur: number, gain = 0.1): void {
	const g = gain * (0.55 + 0.45 * vel);
	const decay = Math.max(1.4, Math.min(3, dur * 1.8));
	modes(s, t, hz, g, decay, vel, MBIRA);
	s.noiseBurst(t, 0.008, Math.min(6000, hz * 5), Math.min(5000, hz * 4), g * 0.16 * vel, 1.5, 0.001);
	// The buzzers on the soundboard rattle along with the tine and fade with it.
	s.swell(t, 'sawtooth', hz, hz, 0.01, decay * 0.5, g * 0.018, [s.lowpass(Math.min(5000, hz * 6), 0.8)]);
}

/**
 * A soft bed under the bar's chord, like a bowed bar: a sine on the note and
 * a quiet one an octave up, slow to bloom, so the bars ring over something.
 */
export function bed(s: Synth, t: number, hz: number, vel: number, dur: number): void {
	const len = dur + 1.2;
	s.swell(t, 'sine', hz, hz, 0.9, len, 0.075 * vel);
	s.swell(t, 'sine', hz * 2.003, hz * 2.003, 1.1, len * 0.8, 0.018 * vel);
}

/** The bass: a low marimba bar, a little rounder. */
export function bass(s: Synth, t: number, hz: number, vel: number): void {
	modes(s, t, hz, 0.16 * (0.6 + 0.4 * vel), Math.min(1.2, barDecay(hz)), vel * 0.5, MARIMBA);
}

/** Frame drum, tom and shaker. Skins have their own inharmonic modes, so they're built like the bars. */
export function drum(s: Synth, t: number, kind: NonNullable<NoteEvent['drum']>, vel: number): void {
	switch (kind) {
		case 'kick':
			// A frame drum struck low in the middle: a pitch drop, two skin modes and a palm slap.
			s.tone(t, 'sine', 110, 62, 0.32, 0.3 * vel);
			s.tone(t, 'sine', 62 * 1.59, 62 * 1.5, 0.14, 0.06 * vel);
			s.noiseBurst(t, 0.05, 900, 400, 0.07 * vel, 0.9);
			break;
		case 'tom':
			s.tone(t, 'sine', 180, 140, 0.24, 0.16 * vel);
			s.tone(t, 'sine', 180 * 1.59, 140 * 1.59, 0.1, 0.04 * vel);
			s.noiseBurst(t, 0.06, 1400, 700, 0.05 * vel, 1);
			break;
		case 'shaker':
			// Seeds in a gourd: soft at the edges, a little darker than before.
			s.noiseBurst(t, 0.07, 5200, 4200, 0.04 * vel, 0.9, 0.02);
			break;
	}
}

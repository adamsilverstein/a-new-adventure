import type { Synth } from '../synth';
import type { NoteEvent } from './score';

/**
 * The storybook band: a music box, a soft pad, plucked strings and light
 * percussion. Each plays one note into a Synth whose `out` is its stem.
 * Levels are set so the full mix sits well under the effects.
 */

export function musicBox(s: Synth, t: number, hz: number, vel: number, dur: number): void {
	s.tine(t, hz, 0.11 * vel, Math.max(1.2, dur * 1.6));
}

/** Two slightly detuned sines and a filtered triangle, blooming in and fading over the bar. */
export function pad(s: Synth, t: number, hz: number, vel: number, dur: number): void {
	const len = dur + 0.9;
	s.swell(t, 'sine', hz, hz, 0.7, len, 0.045 * vel);
	s.swell(t, 'sine', hz * 1.004, hz * 1.004, 0.8, len, 0.04 * vel);
	s.swell(t, 'triangle', hz / 2, hz / 2, 0.9, len, 0.025 * vel, [s.lowpass(900)]);
}

/** A soft plucked string: a filtered triangle with a quick decay and a hint of octave. */
export function pluck(s: Synth, t: number, hz: number, vel: number, dur: number): void {
	const len = Math.max(0.35, dur * 1.4);
	s.swell(t, 'triangle', hz, hz, 0.004, len, 0.1 * vel, [s.lowpass(Math.min(6000, hz * 5), 0.7)]);
	s.tone(t, 'sine', hz * 2, hz * 2, len * 0.3, 0.025 * vel);
}

/** A rounded bass pulse under the drums. */
export function bass(s: Synth, t: number, hz: number, vel: number, dur: number): void {
	s.swell(t, 'sawtooth', hz, hz, 0.01, Math.max(0.25, dur), 0.09 * vel, [s.lowpass(380, 1.2)]);
}

/** Frame drum, tom and shaker. */
export function drum(s: Synth, t: number, kind: NonNullable<NoteEvent['drum']>, vel: number): void {
	switch (kind) {
		case 'kick':
			s.tone(t, 'sine', 120, 45, 0.28, 0.32 * vel);
			s.noiseBurst(t, 0.06, 300, 150, 0.08 * vel, 1);
			break;
		case 'tom':
			s.tone(t, 'sine', 190, 120, 0.2, 0.18 * vel);
			s.noiseBurst(t, 0.08, 500, 300, 0.06 * vel, 1.5);
			break;
		case 'shaker':
			s.noiseBurst(t, 0.06, 7500, 6000, 0.05 * vel, 1.2, 0.015);
			break;
	}
}

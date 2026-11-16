import type { Synth } from './synth';

/**
 * Water, for the river's bed and the troll's cues (#283). A bubble is the
 * sound of an air pocket ringing as it's pushed up: a sine at the pocket's
 * pitch that rises as it shrinks and dies within a few tens of ms.
 */
export function bubble(s: Synth, t: number, hz: number, gain: number, decay = 0.05): void {
	s.tone(t, 'sine', hz, hz * 1.6, decay, gain);
}

/**
 * Something heavy hitting water: a thump, a hiss of spray that brightens
 * then falls, and a scatter of bubbles as it settles. `size` 0.3 (a stone)
 * to 1 (a troll).
 */
export function splash(s: Synth, t: number, size: number, gain: number): void {
	s.tone(t, 'sine', 140 - 60 * size, 45, 0.18 + 0.25 * size, 0.5 * gain * size);
	s.noiseBurst(t, 0.25 + 0.5 * size, 2400, 700, 0.55 * gain, 0.7, 0.012);
	s.noiseBurst(t + 0.03, 0.4 + 0.6 * size, 5200, 1800, 0.25 * gain, 0.9, 0.03);
	const count = Math.round(6 + 14 * size);
	for (let i = 0; i < count; i++) {
		const at = t + 0.08 + s.random() * (0.35 + 0.7 * size);
		const hz = 380 * Math.pow(5, s.random()) * (1.2 - 0.5 * size);
		bubble(s, at, hz, gain * (0.04 + 0.08 * s.random()), 0.03 + 0.06 * s.random());
	}
}

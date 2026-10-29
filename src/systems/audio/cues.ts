import type { BusId } from './mixer';
import type { Synth } from './synth';

/** One entry in the catalogue. README.md lists every cue; keep the two in step. */
export interface CueDef {
	bus: BusId;
	/** Random pitch spread, as a fraction: 0.08 plays at 0.92-1.08x. */
	jitter: number;
	/**
	 * Repeats within `window` seconds climb a semitone each, up to `steps`, so a
	 * spray of coins plays a rising run. Replaces `jitter`'s spread with a tiny one.
	 */
	ladder?: { window: number; steps: number; jitter: number };
	/** Schedule the sound at context time `t`. `pitch` multiplies frequencies, `gain` scales loudness. */
	play(s: Synth, t: number, pitch: number, gain: number): void;
}

/**
 * The cue catalogue. The M1 effects are the placeholders juice/ used to
 * play, moved here unchanged in sound (#52). #66 adds the heirloom chime and
 * the core set alongside them.
 */
export const CUES = {
	crunch: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.2, 2600 * pitch, 500 * pitch, 0.9 * gain, 2);
			s.tone(t, 'sine', 150 * pitch, 45, 0.14, 0.8 * gain);
			s.noiseBurst(t + 0.035, 0.06, 4200 * pitch, 2000, 0.35 * gain, 6);
		},
	},
	boom: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.45, 1500 * pitch, 180, 1 * gain, 1.2);
			s.tone(t, 'sine', 90 * pitch, 30, 0.4, 1 * gain);
		},
	},
	thud: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			s.tone(t, 'triangle', 240 * pitch, 70, 0.1, 0.7 * gain);
			s.noiseBurst(t, 0.05, 1800 * pitch, 800, 0.4 * gain, 3);
		},
	},
	whoosh: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			s.noiseBurst(t, 0.16, 600 * pitch, 2400 * pitch, 0.25 * gain, 1.5);
		},
	},
	hurt: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			s.tone(t, 'square', 330 * pitch, 110, 0.18, 0.35 * gain);
			s.noiseBurst(t, 0.1, 1200, 400, 0.4 * gain, 2);
		},
	},
	jingle: {
		bus: 'sfx',
		jitter: 0,
		ladder: { window: 0.6, steps: 12, jitter: 0.015 },
		play(s, t, pitch, gain) {
			// Two bright pings a fifth apart, the second a beat late: a coin, not a beep.
			s.tone(t, 'triangle', 1318.5 * pitch, 1318.5 * pitch, 0.22, 0.35 * gain);
			s.tone(t + 0.045, 'sine', 1975.5 * pitch, 1975.5 * pitch, 0.28, 0.25 * gain);
		},
	},
	sparkle: {
		bus: 'sfx',
		jitter: 0.08,
		play(s, t, pitch, gain) {
			for (let i = 0; i < 3; i++) s.tone(t + i * 0.03, 'sine', (2093 + i * 330) * pitch, 2093 * pitch, 0.12, 0.12 * gain);
		},
	},
} satisfies Record<string, CueDef>;

export type CueId = keyof typeof CUES;

export function cueDef(id: string): CueDef | undefined {
	return Object.hasOwn(CUES, id) ? (CUES as Record<string, CueDef>)[id] : undefined;
}

/**
 * Pitch ladder state per cue: each repeat within the window climbs a
 * semitone (up to `steps`), and a pause resets it.
 */
export class Ladder {
	private step = 0;
	private last = -Infinity;

	/** Pitch multiplier for a play at `now` seconds, with `jitter` in [-1, 1]. */
	next(def: NonNullable<CueDef['ladder']>, now: number, jitter = 0): number {
		this.step = now - this.last <= def.window ? Math.min(def.steps, this.step + 1) : 0;
		this.last = now;
		return Math.pow(2, this.step / 12) * (1 + jitter * def.jitter);
	}
}

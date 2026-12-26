import type { CueDef } from '.';

/**
 * The tank (#570): a crab as big as a cart, wearing a boat. Each cue lays the game's own wood
 * recordings (samples/sources.ts) over each other, slowed so they sound bigger: nothing in the river
 * should sound larger. A cue whose first recording hasn't loaded plays its code-built sound.
 */
export const TANK_CUES = {
	/** Getting up: old timbers take a weight, and a leg finds the ground. */
	'tank-wake': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 1.95,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'door', 0.55 * gain, 0.62 * pitch)) {
				s.sample(t + 0.5, 'thud', 0.5 * gain, 0.6 * pitch);
				return;
			}
			s.swell(t, 'sawtooth', 62 * pitch, 88 * pitch, 0.4, 0.8, 0.22 * gain, [s.lowpass(420, 3), s.tremolo(t, t + 0.85, 13, 0.8)]);
			s.tone(t + 0.5, 'sine', 90 * pitch, 45, 0.2, 0.4 * gain);
		},
	},
	/** The claw going up: the hull creaks for as long as the wind-up lasts (0.95 s), with two knocks that hurry. */
	'tank-tell': {
		bus: 'sfx',
		jitter: 0.03,
		maxLength: 1.5,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'door', 0.6 * gain, 0.8 * pitch)) {
				s.sample(t + 0.42, 'thud', 0.4 * gain, 0.8 * pitch);
				s.sample(t + 0.72, 'thud', 0.55 * gain, 0.95 * pitch);
				return;
			}
			s.swell(t, 'sawtooth', 70 * pitch, 135 * pitch, 0.7, 0.92, 0.28 * gain, [s.lowpass(560, 3), s.tremolo(t, t + 0.95, 15, 0.75)]);
			s.tone(t + 0.72, 'triangle', 150 * pitch, 90, 0.08, 0.35 * gain);
		},
	},
	/** The claw landing: ground and timber together. */
	'tank-slam': {
		bus: 'sfx',
		jitter: 0.05,
		maxLength: 1.5,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'boom', 0.68 * gain, 0.82 * pitch)) {
				s.sample(t, 'smash-log', 0.36 * gain, 0.66 * pitch);
				return;
			}
			s.tone(t, 'sine', 95 * pitch, 32, 0.35, 0.8 * gain);
			s.noiseBurst(t, 0.2, 900 * pitch, 200, 0.4 * gain, 1.2);
		},
	},
	/** A sword glancing off the hull: a dull knock on planks, over the usual hit. */
	'tank-knock': {
		bus: 'sfx',
		jitter: 0.1,
		maxLength: 0.4,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'thud', 0.6 * gain, 0.85 * pitch)) return;
			s.tone(t, 'triangle', 190 * pitch, 120 * pitch, 0.08, 0.45 * gain);
		},
	},
	/** The boat coming off: planks let go, then the hull lands on its side. The reward, so the fullest of them. */
	'tank-break': {
		bus: 'sfx',
		jitter: 0.04,
		maxLength: 1.7,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'smash-crate', 0.64 * gain, 0.72 * pitch)) {
				s.sample(t + 0.05, 'smash-log', 0.34 * gain, 0.9 * pitch);
				s.sample(t + 0.34, 'boom', 0.28 * gain, 0.95 * pitch);
				return;
			}
			s.noiseBurst(t, 0.22, 1100 * pitch, 380 * pitch, 0.5 * gain, 2);
			s.tone(t, 'triangle', 190 * pitch, 80 * pitch, 0.16, 0.5 * gain);
			s.ticks(t + 0.02, 9, 0.3, 1500 * pitch, 3000 * pitch, 0.3 * gain);
			s.tone(t + 0.34, 'sine', 85 * pitch, 38, 0.25, 0.4 * gain);
		},
	},
} satisfies Record<string, CueDef>;

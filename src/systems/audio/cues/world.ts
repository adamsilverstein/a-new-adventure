import type { CueDef } from '.';
import { SAMPLE_GAIN } from '../samples/gains';
import { C5, semis } from './notes';

/** Coins, doors, chests and the bank. */
export const WORLD_CUES = {
	/** A coin: two bright pings a fifth apart, climbing a semitone per quick pickup. */
	jingle: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 0.45,
		ladder: { window: 0.6, steps: 12, jitter: 0.015 },
		play(s, t, pitch, gain) {
			if (s.sample(t, 'coin', SAMPLE_GAIN.jingle * gain, pitch)) return;
			s.tone(t, 'triangle', 1318.5 * pitch, 1318.5 * pitch, 0.22, 0.3 * gain);
			s.tone(t + 0.045, 'sine', 1975.5 * pitch, 1975.5 * pitch, 0.28, 0.22 * gain);
		},
	},
	/** Coins spilling out: three high glints. */
	sparkle: {
		bus: 'sfx',
		jitter: 0.08,
		maxLength: 0.3,
		play(s, t, pitch, gain) {
			for (let i = 0; i < 3; i++) s.tone(t + i * 0.03, 'sine', (2093 + i * 330) * pitch, 2093 * pitch, 0.12, 0.12 * gain);
		},
	},
	/** Coins still on the ground near the heir: one faint high glint, now and then, so they read as worth picking up. */
	'coin-glint': {
		bus: 'sfx',
		jitter: 0.12,
		maxLength: 0.6,
		play(s, t, pitch, gain) {
			s.tine(t, 2637 * pitch, 0.08 * gain, 0.5);
			s.tone(t + 0.04, 'sine', 3951 * pitch, 3951 * pitch, 0.18, 0.025 * gain);
		},
	},
	/** Walking into a way that won't open: a dull wooden knock, low and short, so it reads as "not here". */
	blocked: {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 0.35,
		minGap: 0.3,
		play(s, t, pitch, gain) {
			s.tone(t, 'sine', 150 * pitch, 85 * pitch, 0.14, 0.6 * gain);
			s.noiseBurst(t, 0.08, 420 * pitch, 260 * pitch, 0.4 * gain, 1.4);
			s.tone(t + 0.07, 'sine', 120 * pitch, 70 * pitch, 0.12, 0.3 * gain);
		},
	},
	/** A wooden door: a short creak, then the thunk of it swinging home. */
	door: {
		bus: 'sfx',
		jitter: 0.06,
		maxLength: 1.15,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'door', SAMPLE_GAIN.door * gain, pitch)) return;
			const bp = s.ac.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 900 * pitch;
			bp.Q.value = 6;
			const grain = s.tremolo(t, t + 0.26, 42, 0.7);
			s.swell(t, 'sawtooth', 170 * pitch, 230 * pitch, 0.06, 0.26, 0.35 * gain, [bp, grain]);
			s.tone(t + 0.24, 'sine', 120 * pitch, 55, 0.18, 0.5 * gain);
			s.noiseBurst(t + 0.24, 0.1, 700 * pitch, 300, 0.25 * gain, 1.5);
		},
	},
	/** A chest lid: creak, the latch, and a small rising sparkle of what's inside. */
	'chest-open': {
		bus: 'sfx',
		jitter: 0.03,
		wet: 0.12,
		maxLength: 0.85,
		play(s, t, pitch, gain) {
			if (s.sample(t, 'chest-open', SAMPLE_GAIN['chest-open'] * gain, pitch)) return;
			const bp = s.ac.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 1100 * pitch;
			bp.Q.value = 5;
			const grain = s.tremolo(t, t + 0.3, 36, 0.6);
			s.swell(t, 'sawtooth', 200 * pitch, 150 * pitch, 0.08, 0.3, 0.5 * gain, [bp, grain]);
			s.noiseBurst(t + 0.02, 0.03, 3500, 3000, 0.6 * gain, 4);
			[0, 4, 7, 12].forEach((n, i) => s.tone(t + 0.28 + i * 0.07, 'triangle', C5 * 2 * semis(n) * pitch, C5 * 2 * semis(n) * pitch, 0.5, 0.2 * gain));
		},
	},
	/**
	 * A magic item found: do, sol and re rolled up the guitar in stacked
	 * fifths, and one music-box tine landing on the third above.
	 */
	'item-found': {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2,
		minGap: 0.5,
		keyed: true,
		strings: true,
		wet: 0.3,
		play(s, t, pitch, gain) {
			const hz = (n: number) => C5 * semis(n) * pitch;
			s.pluck(t, 'nylon', hz(-12), 0.14 * gain, { vel: 0.7, damp: 1.3 });
			s.pluck(t + 0.09, 'twelve', hz(-5), 0.12 * gain, { vel: 0.75, damp: 1.25 });
			s.pluck(t + 0.18, 'twelve', hz(2), 0.12 * gain, { vel: 0.8, damp: 1.2 });
			s.tine(t + 0.36, hz(16), 0.07 * gain, 1.1);
		},
	},
	/** Banking at the family house: a cascade of coins, then a warm chord strummed slowly on the guitar. */
	bank: {
		bus: 'sfx',
		jitter: 0,
		maxLength: 2.4,
		minGap: 1,
		strings: true,
		wet: 0.25,
		play(s, t, pitch, gain) {
			for (let i = 0; i < 8; i++) {
				const p = semis(i) * pitch;
				s.tone(t + i * 0.055, 'triangle', 1318.5 * p, 1318.5 * p, 0.2, 0.16 * gain);
				s.tone(t + i * 0.055 + 0.03, 'sine', 1975.5 * p, 1975.5 * p, 0.22, 0.1 * gain);
			}
			[-12, -5, 0, 4, 7].forEach((n, i) => s.pluck(t + 0.5 + i * 0.035, 'nylon', (C5 / 2) * semis(n) * pitch, 0.1 * gain, { vel: 0.75, damp: 1.3 - i * 0.03 }));
		},
	},
} satisfies Record<string, CueDef>;

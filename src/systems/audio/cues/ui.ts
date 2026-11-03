import type { CueDef } from '.';
import { C5, semis } from './notes';

/** Menus and screens, on the ui bus: small music-box tines, so the menus sound like the family's. */
export const UI_CUES = {
	/** A menu or screen opening: two tines rising a fifth. */
	'ui-open': {
		bus: 'ui',
		jitter: 0,
		maxLength: 0.9,
		play(s, t, pitch, gain) {
			s.tine(t, C5 * pitch, 0.12 * gain, 0.6);
			s.tine(t + 0.06, C5 * semis(7) * pitch, 0.12 * gain, 0.7);
		},
	},
	/** Closing: the same two tines falling. */
	'ui-close': {
		bus: 'ui',
		jitter: 0,
		maxLength: 0.9,
		play(s, t, pitch, gain) {
			s.tine(t, C5 * semis(7) * pitch, 0.12 * gain, 0.6);
			s.tine(t + 0.06, C5 * pitch, 0.12 * gain, 0.7);
		},
	},
	/** Moving between options: one soft tick of a tine. */
	'ui-move': {
		bus: 'ui',
		jitter: 0.02,
		maxLength: 0.4,
		play(s, t, pitch, gain) {
			s.tine(t, C5 * semis(12) * pitch, 0.14 * gain, 0.25);
		},
	},
} satisfies Record<string, CueDef>;

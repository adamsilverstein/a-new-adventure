import type { RoomArea } from '@core/types';
import type { StemId } from './score';

/** What the game is doing, as far as the music cares. */
export interface MusicState {
	area: RoomArea;
	/** Live enemies in the room. */
	enemies: number;
	/** The guardian fight is on. */
	guardian: boolean;
	/** The heir has fallen and the next one hasn't started. */
	mourning: boolean;
}

export const CALM_VILLAGE: MusicState = { area: 'village', enemies: 0, guardian: false, mourning: false };

/**
 * Stem levels for a state. The village carries the tune; the forest trades
 * the waltz for the rippling arpeggio and keeps the tune as a faint memory;
 * enemies bring in the drums and pull the tune back; the guardian fight is
 * drums and arpeggio over a full pad; after a death only the pad remains.
 */
export function layerGains(s: MusicState): Record<StemId, number> {
	if (s.mourning) return { pad: 0.6, melody: 0, waltz: 0, explore: 0, combat: 0 };
	if (s.guardian) return { pad: 1, melody: 0, waltz: 0, explore: 0.6, combat: 1 };
	// The castle has no theme of its own yet (M3), so it plays the village waltz.
	// The river has no layer of its own until #283 (W2-09), so it plays the forest's.
	const forest = s.area === 'forest' || s.area === 'river';
	const fight = s.enemies > 0;
	return {
		pad: 0.8,
		melody: (forest ? 0.35 : 1) * (fight ? 0.6 : 1),
		waltz: forest ? 0 : fight ? 0.5 : 0.9,
		explore: forest ? 1 : 0,
		combat: fight ? 1 : 0,
	};
}

/** Seconds (time constant) a stem takes to move toward its new level. Drums arrive fast, everything leaves slowly. */
export function fadeTime(stem: StemId, rising: boolean): number {
	if (!rising) return 0.8;
	return stem === 'combat' ? 0.15 : 0.5;
}

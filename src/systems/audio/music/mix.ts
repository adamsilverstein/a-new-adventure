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
 * the river trades the arpeggio for its own falling ripple (#283), with the
 * tune fainter still; enemies bring in the drums and pull the tune back; a
 * guardian fight is drums and the area's figure over a full pad; after a
 * death only the pad remains. With `recorded` (the music's instruments have
 * loaded, #474) the river at peace is the recorded blend instead.
 */
export function layerGains(s: MusicState, recorded = false): Record<StemId, number> {
	const none = { riverBed: 0, riverGuest: 0 };
	if (s.mourning) return { pad: 0.6, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, ...none };
	const river = s.area === 'river';
	if (s.guardian) return { pad: 1, melody: 0, waltz: 0, explore: river ? 0 : 0.6, river: river ? 0.6 : 0, combat: 1, ...none };
	// The river at peace, once its recorded instruments have loaded (#474): the guitar and klezmer blend alone.
	// It is in its own mode (freygish), so nothing code-built plays over it.
	if (river && recorded && s.enemies === 0) return { pad: 0, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, riverBed: 1, riverGuest: 1 };
	// The castle has no theme of its own yet (M3), so it plays the village waltz.
	const wild = s.area === 'forest' || river;
	const fight = s.enemies > 0;
	return {
		pad: 0.8,
		melody: (river ? 0.25 : wild ? 0.35 : 1) * (fight ? 0.6 : 1),
		waltz: wild ? 0 : fight ? 0.5 : 0.9,
		explore: s.area === 'forest' ? 1 : 0,
		river: river ? 1 : 0,
		combat: fight ? 1 : 0,
		...none,
	};
}

/** Seconds (time constant) a stem takes to move toward its new level. Drums arrive fast, everything leaves slowly. */
export function fadeTime(stem: StemId, rising: boolean): number {
	if (!rising) return 0.8;
	return stem === 'combat' ? 0.15 : 0.5;
}

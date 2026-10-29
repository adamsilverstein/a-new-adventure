import type { LayerId } from './score';

/** What the music listens to. */
export interface MusicState {
	area: 'village' | 'forest' | 'castle';
	/** Live enemies in the heir's room. */
	enemies: number;
	/** A guardian fight is on (between guardian:encountered and guardian:resolved). */
	guardian: boolean;
}

export const LAYERS: LayerId[] = ['base', 'village', 'forest', 'combat'];

/**
 * Target gain of each stem. The village tune belongs to the village and the
 * harp to the forest; a fight brings in the drums and pulls the tune back so
 * the fight sits on top of the place rather than replacing it. The guardian
 * fight drops the tune altogether.
 */
export function layerGains(s: MusicState): Record<LayerId, number> {
	const home = s.area === 'village';
	const fight = s.enemies > 0 || s.guardian;
	const tune = s.guardian ? 0 : fight ? 0.45 : 1;
	return {
		base: s.guardian ? 0.6 : home ? 0.8 : 0.7,
		village: home ? tune : 0,
		forest: home ? 0 : s.guardian ? 0.25 : tune,
		combat: fight ? 1 : 0,
	};
}

/** Seconds (time constant) a stem takes to move: fights arrive fast and leave slowly, places blend. */
export function fadeSeconds(layer: LayerId, rising: boolean): number {
	if (layer === 'combat') return rising ? 0.15 : 1.2;
	return rising ? 0.6 : 0.9;
}

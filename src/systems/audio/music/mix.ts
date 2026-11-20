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
	/** How far from home the heir is (`depthLevel`): 1 adds a second guitar, 2 a high twelve-string over it. */
	depth: 0 | 1 | 2;
	/** The heir is on their last heart. */
	wounded: boolean;
}

export const CALM_VILLAGE: MusicState = { area: 'village', enemies: 0, guardian: false, mourning: false, depth: 0, wounded: false };

/** Doors from the village at which the music gains its second and third levels. */
export const DEPTH_HOPS = [4, 8] as const;
/** The generation from which every room plays one level deeper. */
export const DEPTH_GENERATION = 4;

/**
 * The music's depth for a room that many doors from the village, in that
 * generation (#257): 0 in and around the village and at the forest's edge,
 * 1 from the fourth door out, 2 from the eighth, and one more from the
 * fourth heir on, so a late run's opening differs from the first.
 */
export function depthLevel(hops: number, generation: number): 0 | 1 | 2 {
	const room = hops >= DEPTH_HOPS[1] ? 2 : hops >= DEPTH_HOPS[0] ? 1 : 0;
	return Math.min(2, room + (generation >= DEPTH_GENERATION ? 1 : 0)) as 0 | 1 | 2;
}

/** On the last heart (or less of one), and still standing. */
export const isWounded = (hearts: number): boolean => hearts > 0 && hearts <= 1;

/**
 * Stem levels for a state. The village carries the tune; the forest trades
 * the waltz for the rippling arpeggio and keeps the tune as a faint memory;
 * the river trades the arpeggio for its own falling ripple (#283), with the
 * tune fainter still; enemies bring in the drums and pull the tune back; a
 * guardian fight is drums and the area's figure over a full pad; after a
 * death only the pad remains. Depth adds the second guitar and then the
 * high twelve-string and takes nothing away (#257). On the last heart the
 * heartbeat comes in, the tune and the waltz step back and the added lines
 * leave.
 */
export function layerGains(s: MusicState): Record<StemId, number> {
	const none = { harmony: 0, descant: 0, wounded: 0 };
	if (s.mourning) return { pad: 0.6, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, ...none };
	const river = s.area === 'river';
	if (s.guardian) return { pad: 1, melody: 0, waltz: 0, explore: river ? 0 : 0.6, river: river ? 0.6 : 0, combat: 1, ...none, wounded: s.wounded ? 0.8 : 0 };
	// The castle has no theme of its own yet (M3), so it plays the village waltz.
	const wild = s.area === 'forest' || river;
	const fight = s.enemies > 0;
	const hurt = s.wounded;
	return {
		pad: 0.8,
		melody: (river ? 0.25 : wild ? 0.35 : 1) * (fight ? 0.6 : 1) * (hurt ? 0.4 : 1),
		waltz: (wild ? 0 : fight ? 0.5 : 0.9) * (hurt ? 0.5 : 1),
		explore: s.area === 'forest' ? 1 : 0,
		river: river ? 1 : 0,
		combat: fight ? 1 : 0,
		harmony: s.depth >= 1 && !hurt ? (fight ? 0.5 : 0.8) : 0,
		descant: s.depth >= 2 && !hurt ? (fight ? 0.4 : 0.7) : 0,
		// Under the drums it shares the downbeat with the frame drum and the bass, so it gives a little.
		wounded: hurt ? (fight ? 0.7 : 1) : 0,
	};
}

/** Seconds (time constant) a stem takes to move toward its new level. Drums arrive fast, everything leaves slowly. */
export function fadeTime(stem: StemId, rising: boolean): number {
	if (!rising) return 0.8;
	return stem === 'combat' ? 0.15 : 0.5;
}

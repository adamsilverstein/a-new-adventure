import type { GameEvents } from '@core/events';

export type DoorstepStage = GameEvents['doorstep:stage']['stage'];

/**
 * What a later heir's first moments in the square are about (#726): one thing at a time, the ancestor's letter first.
 * Leaving the square ends it, and what still waited is dropped. The founder has no letter to wait for but their own lesson.
 */
export function doorstepStage(now: {
	generation: number;
	/** The heir hasn't left the square in this life. */
	home: boolean;
	chestOpened: boolean;
	letter: boolean;
	/** A place line is up, or waits. */
	line: boolean;
}): DoorstepStage {
	if (now.generation < 2 || !now.home) return null;
	if (now.letter) return 'letter';
	if (!now.chestOpened) return 'chest';
	return now.line ? 'line' : null;
}

/** Story's lines about a place wait; an answer to what the heir just did (a barred door, a held waystone) never does. */
export const isPlaceLine = (id: string): boolean => id.startsWith('place.');

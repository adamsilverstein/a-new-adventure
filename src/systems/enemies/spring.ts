import { prefersReducedMotion } from '@core/motion';
import type { Vec2 } from '@core/types';

/**
 * A rusher's answer to button mashing (#645), once the family has broken a seal. The blow that would fell it, from
 * a hammered button, meets air: it springs back, lands crouched and comes straight in. A blow
 * after half a beat's wait still lands. Seconds and metres.
 */
export const SPRING = {
	/** Two presses of attack no further apart than this, in real time, are mashing. Swings can't tell: a hit's pause makes one every 0.25 s as quick as the sword goes. */
	quick: 0.2,
	/** The leap. Most of the ground is covered at once, so the swing after it falls short too. */
	time: 0.3,
	distance: 3,
	/** It lands about this far from the heir: well out of reach, and close enough to come back in at once. */
	land: 4.2,
	/** With less floor than this to spring over, it stands its ground. */
	least: 1.4,
	/** Crouched where it landed. The warning runs from the start of the leap, so it is 0.47 in all, against 0.55 for an ordinary one. */
	tell: 0.17,
	/** The way back in: how long, how fast at most, and the share of it gone when the blow lands. */
	lungeTime: 0.28,
	lungeSpeed: 17,
	strikeAt: 0.75,
	/** It strikes from here if it gets there first. The swing of a masher reaches 2.35. */
	reach: 1.65,
	/** Open for this long afterwards, against 0.8 after an ordinary attack: dodging the counter pays. */
	recover: 1.3,
	/** Top of the leap. */
	height: 0.8,
} as const;

/** Share of the leap covered after `t` of 0 to 1. */
export const leapt = (t: number): number => 1 - (1 - t) ** 2;

/** How far off the ground it is `t` of the way through the leap. It slides back with reduced motion. */
export const leapHeight = (t: number): number => (prefersReducedMotion() ? 0 : 4 * t * (1 - t) * SPRING.height);

/** Which way to spring from `from`, facing `heir`: straight back, or slanting off if there is clearly more floor there. Null when hemmed in. */
export function springWay(from: Vec2, heir: Vec2, floor: (dir: Vec2) => number): { dir: Vec2; distance: number } | null {
	const back = Math.atan2(from.z - heir.z, from.x - heir.x);
	const most = Math.min(SPRING.distance, SPRING.land - Math.hypot(from.x - heir.x, from.z - heir.z));
	let best: { dir: Vec2; distance: number } | null = null;
	for (const turn of [0, 0.5, -0.5, 1, -1]) {
		const dir = { x: Math.cos(back + turn), z: Math.sin(back + turn) };
		const distance = Math.min(most, floor(dir));
		if (distance >= SPRING.least && distance > (best?.distance ?? 0) + 0.3) best = { dir, distance };
	}
	return best;
}

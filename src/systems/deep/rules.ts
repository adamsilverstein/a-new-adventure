import type { RoomId } from '@core/types';

/** Water the heir crosses on the way to the bridge: where in each deep channel it swims (they all run north; at the landing it keeps to the wide shallows' side), and how near one they must stand, metres. */
export const DEEPS: Record<RoomId, { lanes: readonly number[]; near: number }> = {
	// The jetty crosses it, but its far door is barred: the path by the bank is as near as most heirs come.
	'ferry-landing': { lanes: [7.05], near: 7.5 },
	'stepping-stones': { lanes: [-4.5, 0, 4.5], near: 5 },
};

export const DEEP = {
	/** Seconds the room must be quiet first. */
	quiet: 0.7,
	/** Seconds of it. */
	lasts: 3.2,
	/** Metres across, arms and all, and how far it goes in that time. */
	size: 7.6,
	goes: 4.2,
	/** It sinks out of sight this fast when something happens. */
	flees: 0.35,
} as const;

const smooth = (from: number, to: number, v: number) => {
	const k = Math.min(1, Math.max(0, (v - from) / (to - from)));
	return k * k * (3 - 2 * k);
};

/** `t` seconds in: how plain it is, how wide its eyes are, and metres it has come. Null once it is gone. */
export function deepAt(t: number): { shown: number; eyes: number; gone: number } | null {
	if (t < 0 || t >= DEEP.lasts) return null;
	return {
		shown: smooth(0, 0.7, t) * (1 - smooth(DEEP.lasts - 0.65, DEEP.lasts, t)),
		// Open after the shape is there, shut before it goes.
		eyes: smooth(0.75, 0.95, t) * (1 - smooth(DEEP.lasts - 0.95, DEEP.lasts - 0.7, t)),
		gone: (t / DEEP.lasts) * DEEP.goes,
	};
}

/** The channel it takes: the one nearest the heir, or null while they are too far from any. */
export function laneFor(roomId: RoomId, x: number): number | null {
	const deep = DEEPS[roomId];
	if (!deep) return null;
	const lane = deep.lanes.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
	return Math.abs(lane - x) <= deep.near ? lane : null;
}

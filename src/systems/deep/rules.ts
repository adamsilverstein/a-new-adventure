import type { RoomId } from '@core/types';
import type { BlockDef } from '../world/rooms';

/** Water the heir crosses on the way to the bridge. */
interface Deep {
	/** Where in each deep channel it swims (they all run north), and how near one the heir must stand, metres. */
	lanes: readonly number[];
	near: number;
	/** Metres across, arms and all, and how far the glow of its eyes reaches. */
	size: number;
	glow: number;
}

export const DEEPS: Record<RoomId, Deep> = {
	// The jetty crosses it, but its far door is barred: the path by the bank is as near as most heirs come. Shallows either side, so there is room for all of it.
	'ferry-landing': { lanes: [7.05], near: 7.5, size: 7.6, glow: 0.76 },
	// As wide as the channel, and no wider: its eyes and their glow stay between the banks.
	'stepping-stones': { lanes: [-4.5, 0, 4.5], near: 5, size: 4.4, glow: 0.27 },
};

/** Where its eyes are and how big, as shares of half its size: out from its middle, ahead of it, and across. */
export const EYES = { out: 0.085, ahead: 0.6, r: 0.044 } as const;

export const DEEP = {
	/** Seconds the room must be quiet first. */
	quiet: 0.7,
	/** Seconds of it. */
	lasts: 3.2,
	/** Seconds in, its eyes are wide open: from here on the family has seen it. */
	looks: 0.95,
	/** Metres it goes in that time. */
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
		eyes: smooth(0.75, DEEP.looks, t) * (1 - smooth(DEEP.lasts - 0.95, DEEP.lasts - 0.7, t)),
		gone: (t / DEEP.lasts) * DEEP.goes,
	};
}

type Water = Pick<BlockDef, 'kind' | 'x' | 'z' | 'w' | 'd'>;

/** The open stretch of deep water along `x` that `z` is in or nearest to, past any boards across it, or null. */
function stretch(blocks: readonly Water[], x: number, z: number): { from: number; to: number } | null {
	const spans: { from: number; to: number }[] = [];
	const along = blocks.filter((b) => (b.kind === 'gap' || b.kind === 'plank') && Math.abs(b.x - x) < b.w / 2).map((b) => ({ from: b.z - b.d / 2, to: b.z + b.d / 2 }));
	for (const s of along.sort((a, b) => a.from - b.from)) {
		const last = spans[spans.length - 1];
		if (last && s.from <= last.to + 0.01) last.to = Math.max(last.to, s.to);
		else spans.push({ ...s });
	}
	const off = (s: { from: number; to: number }) => Math.max(s.from - z, z - s.to, 0);
	return spans.sort((a, b) => off(a) - off(b))[0] ?? null;
}

/**
 * Where its middle starts, for an heir at `x`, `z`: in the nearest channel, passing them halfway, with its eyes
 * over water all the way. Null while they are too far from any, or the channel by them is too short.
 */
export function startFor(roomId: RoomId, blocks: readonly Water[], x: number, z: number): { x: number; z: number } | null {
	const deep = DEEPS[roomId];
	if (!deep) return null;
	const lane = deep.lanes.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
	const water = Math.abs(lane - x) <= deep.near ? stretch(blocks, lane, z) : null;
	if (!water) return null;
	const ahead = (EYES.ahead * deep.size) / 2;
	const [first, last] = [water.to - deep.glow, water.from + deep.glow + DEEP.goes];
	if (first < last || Math.abs(Math.min(first, Math.max(last, z)) - z) > DEEP.goes) return null;
	return { x: lane, z: Math.min(first, Math.max(last, z + DEEP.goes / 2 - ahead)) + ahead };
}

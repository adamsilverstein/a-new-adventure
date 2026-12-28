import type { Vec2 } from '@core/types';

/** Turns to try from the way the heir faces, nearest first. */
const TURNS = [0, 45, -45, 90, -90, 135, -135, 180];
/** How far the tallest fallen heir reaches from their feet as drawn, metres. */
export const FALLEN_LENGTH = 2.15;
/** How far to each side, elbows and all but the sword. */
export const HALF_WIDTH = 0.5;
/** Dry ground wanted all round the body: a hand's breadth. */
const EDGE = 0.1;
/** Where the body is sampled across, and the ground round it. */
const BODY = [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48];
const ROUND = [0, HALF_WIDTH + EDGE, -HALF_WIDTH - EDGE] as const;
/** The furthest the last blow throws an heir who can't lie dry where they stood. */
export const THROWN_MOST = 3;
const THROWN_STEP = 0.1;
/** Less than this of `overWater` is ground that is only close to the edge. */
const OVER = 0.13;
/** Ways the blow can throw them: many, to find the gap between two trees. */
const THROWS = 48;

/** The water and holes about the heir. Spots are relative to them. */
export interface Wet {
	/** Whether there is dry floor at a spot. */
	dry(x: number, z: number): boolean;
	/** Metres the heir's whole body can be thrown that way before it meets something solid, up to `THROWN_MOST`. */
	reach(way: Vec2): number;
}

export interface Fall {
	/** The way the body points, feet to head. */
	way: Vec2;
	/** Where the feet end up, relative to the heir: where they stand, but for one who can't lie dry there. */
	thrown: Vec2;
}

/**
 * How a dying heir drops, so the body lies clear of walls, water, holes and whoever struck them: the way they face,
 * or the nearest turn from it with room. One struck down in the water, or with no room for the body beside it, is thrown clear first.
 *
 * @param open Metres clear of walls that way from a spot relative to the heir, up to `FALLEN_LENGTH`.
 * @param others Fighters standing near, relative to the heir.
 */
export function fallWay(facing: Vec2, open: (way: Vec2, from: Vec2) => number, others: readonly (Vec2 & { radius: number })[], wet: Wet = { dry: () => true, reach: () => 0 }): Fall {
	const { dry } = wet;
	const ways = TURNS.map((turn) => {
		const a = (turn * Math.PI) / 180;
		return { x: facing.x * Math.cos(a) + facing.z * Math.sin(a), z: facing.z * Math.cos(a) - facing.x * Math.sin(a) };
	});
	let best: Fall = { way: facing, thrown: { x: 0, z: 0 } };
	let least = Infinity;
	/** The best way to lie with the feet there, if it beats the rest so far. */
	const lie = (thrown: Vec2): void => {
		for (const [i, way] of ways.entries()) {
			// Through a wall or over water is worse than under a foe, and any of them is worse than a turn or a throw.
			let cost = i * 0.05 + Math.hypot(thrown.x, thrown.z) * 0.3;
			// The dearest checks last, and only while this could still be the best.
			if (cost >= least) return;
			for (const o of others) {
				const x = o.x - thrown.x;
				const z = o.z - thrown.z;
				const along = Math.min(FALLEN_LENGTH, Math.max(0, x * way.x + z * way.z));
				const gap = Math.hypot(x - way.x * along, z - way.z * along) - o.radius - 0.35;
				cost += Math.max(0, -gap);
			}
			cost += overWater(way, thrown, dry, (least - cost) / 20) * 20;
			if (cost >= least) continue;
			cost += Math.max(0, FALLEN_LENGTH - open(way, thrown)) * 4;
			if (cost < least - 1e-9) {
				least = cost;
				best = { way, thrown };
			}
		}
	};
	lie(best.thrown);
	if (overWater(best.way, best.thrown, dry, Infinity) < OVER) return best;
	const stay = best;
	/** Dry ground for the feet, clear of its edge. */
	const firm = (x: number, z: number) => dry(x - EDGE, z) && dry(x + EDGE, z) && dry(x, z - EDGE) && dry(x, z + EDGE);
	const spots: Vec2[] = [];
	for (let i = 0; i < THROWS; i++) {
		const a = (i / THROWS) * 2 * Math.PI;
		const way = { x: Math.sin(a), z: Math.cos(a) };
		const room = Math.min(THROWN_MOST, wet.reach(way));
		for (let n = 1; n * THROWN_STEP < room + THROWN_STEP; n++) {
			const m = Math.min(n * THROWN_STEP, room);
			if (firm(way.x * m, way.z * m)) spots.push({ x: way.x * m, z: way.z * m });
		}
	}
	// Nearest first, so the far ones are soon ruled out.
	spots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
	for (const spot of spots) lie(spot);
	// A strip too narrow for most of the body isn't worth a throw.
	if (overWater(best.way, best.thrown, dry, Infinity) > FALLEN_LENGTH / 2) return stay;
	return best;
}

/** How much of the body has water or a hole under it, as metres of its length. Ground that is only too close to the edge counts for a little. Stops counting at `most`. */
function overWater(way: Vec2, feet: Vec2, dry: (x: number, z: number) => boolean, most: number): number {
	const parts = 24;
	const length = FALLEN_LENGTH + 2 * EDGE;
	const wet = (m: number, side: number) => !dry(feet.x + way.x * m - way.z * side, feet.z + way.z * m + way.x * side);
	let sum = 0;
	// The far end first: it is the likeliest to be over the water.
	for (let i = parts; i >= 0 && (sum / (parts + 1)) * length < most; i--) {
		const m = (i / parts) * length - EDGE;
		if (m >= 0 && m <= FALLEN_LENGTH) sum += BODY.filter((side) => wet(m, side)).length / BODY.length;
		if (ROUND.some((side) => wet(m, side))) sum += 0.05;
	}
	return (sum / (parts + 1)) * length;
}

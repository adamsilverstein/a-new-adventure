import type { Vec2 } from '@core/types';

/** Turns to try from the way the heir faces, nearest first. */
const TURNS = [0, 45, -45, 90, -90, 135, -135, 180];
/** How far a fallen heir reaches from their feet, metres. */
export const FALLEN_LENGTH = 1.9;
/** How far to each side, about the shoulders. */
const HALF_WIDTH = 0.3;
/** The furthest the last blow throws an heir who stood in water, to reach dry ground. */
export const THROWN_MOST = 2.5;
const THROWN_STEP = 0.25;
/** How far past the water's edge the feet land. */
const HEEL = 0.1;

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
	/** Where the feet end up, relative to the heir: where they stand, but for one who stood in water. */
	thrown: Vec2;
}

/**
 * How a dying heir drops, so the body lies clear of walls, water, holes and whoever struck them: the way they face,
 * or the nearest turn from it with room. One struck down in the water is thrown to the bank first.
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
	const spots: Vec2[] = [{ x: 0, z: 0 }];
	if (!dry(0, 0)) {
		for (const way of ways) {
			const room = Math.min(THROWN_MOST, wet.reach(way));
			for (let m = THROWN_STEP; m <= room; m += THROWN_STEP) if (dry(way.x * m, way.z * m) && dry(way.x * (m - HEEL), way.z * (m - HEEL))) spots.push({ x: way.x * m, z: way.z * m });
		}
	}
	let best: Fall = { way: facing, thrown: spots[0]! };
	let least = Infinity;
	for (const thrown of spots) {
		for (const [i, way] of ways.entries()) {
			// Through a wall or over water is worse than under a foe, and any of them is worse than a turn or a throw.
			let cost = i * 0.05 + Math.hypot(thrown.x, thrown.z) * 0.3 + (Math.max(0, FALLEN_LENGTH - open(way, thrown)) + overWater(way, thrown, dry)) * 4;
			for (const o of others) {
				const x = o.x - thrown.x;
				const z = o.z - thrown.z;
				const along = Math.min(FALLEN_LENGTH, Math.max(0, x * way.x + z * way.z));
				const gap = Math.hypot(x - way.x * along, z - way.z * along) - o.radius - 0.35;
				cost += Math.max(0, -gap);
			}
			if (cost < least - 1e-9) {
				least = cost;
				best = { way, thrown };
			}
		}
	}
	return best;
}

/** Metres of the body with water or a hole under them. */
function overWater(way: Vec2, feet: Vec2, dry: (x: number, z: number) => boolean): number {
	const parts = 10;
	let wet = 0;
	for (let i = 0; i <= parts; i++) {
		const m = (i / parts) * FALLEN_LENGTH;
		if ([0, HALF_WIDTH, -HALF_WIDTH].some((side) => !dry(feet.x + way.x * m - way.z * side, feet.z + way.z * m + way.x * side))) wet++;
	}
	return (wet / (parts + 1)) * FALLEN_LENGTH;
}

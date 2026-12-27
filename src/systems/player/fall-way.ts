import type { Vec2 } from '@core/types';

/** Turns to try from the way the heir faces, nearest first. */
const TURNS = [0, 45, -45, 90, -90, 135, -135, 180];
/** How far a fallen heir reaches from their feet, metres. */
export const FALLEN_LENGTH = 1.9;

/**
 * Which way a dying heir drops, so the body lies clear of walls and of whoever struck them: the way they face, or
 * the nearest turn from it with room.
 *
 * @param open Metres of clear floor that way, up to `FALLEN_LENGTH`.
 * @param others Fighters standing near, relative to the heir.
 */
export function fallWay(facing: Vec2, open: (way: Vec2) => number, others: readonly (Vec2 & { radius: number })[]): Vec2 {
	let best = facing;
	let least = Infinity;
	for (const [i, turn] of TURNS.entries()) {
		const a = (turn * Math.PI) / 180;
		const way = { x: facing.x * Math.cos(a) + facing.z * Math.sin(a), z: facing.z * Math.cos(a) - facing.x * Math.sin(a) };
		// Through a wall is worse than under a foe, and either is worse than any turn.
		let cost = i * 0.05 + (FALLEN_LENGTH - Math.min(FALLEN_LENGTH, open(way))) * 4;
		for (const o of others) {
			const along = Math.min(FALLEN_LENGTH, Math.max(0, o.x * way.x + o.z * way.z));
			const gap = Math.hypot(o.x - way.x * along, o.z - way.z * along) - o.radius - 0.35;
			cost += Math.max(0, -gap);
		}
		if (cost < least - 1e-9) {
			least = cost;
			best = way;
		}
	}
	return best;
}

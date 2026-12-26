import type { RoomId } from '@core/types';
import { ROOMS, START_ROOM } from './rooms';

/** Rooms walked through to get to each room from the village, by the shortest way. */
const STEPS: ReadonlyMap<RoomId, number> = (() => {
	const steps = new Map<RoomId, number>([[START_ROOM, 0]]);
	// A map visits what is added while it is being walked, so this goes room by room outwards.
	for (const [id, n] of steps) for (const door of ROOMS[id]?.doors ?? []) if (!steps.has(door.to)) steps.set(door.to, n + 1);
	return steps;
})();

const FURTHEST = Math.max(...STEPS.values());

/** How far a room is from the village, from 0 there to 1 at the far end of the river: how worn and overgrown its pieces are. */
export const wildness = (room: RoomId): number => (STEPS.get(room) ?? 0) / FURTHEST;

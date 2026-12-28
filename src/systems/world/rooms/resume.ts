import type { GameContext } from '@core/context';
import type { GameEvents } from '@core/events';
import { lifeOf, type Place } from '@core/life';
import { RIVER_OPEN, ROOMS, arrival, type RoomStateDef } from './index';

/** How `run:started` tells everyone that this life goes on where it was (#830). */
export type Resumed = NonNullable<GameEvents['run:started']['resumed']>;

/** The heir's own half width, and a hand's breadth. */
const ROOM_FOR_HEIR = 0.45;
/** A room that has closed the tab this often in a row, before it had held for a moment, isn't tried again. */
const TRIES = 3;
/** Whether an heir put down at `at` could stand there: not in a wall or anything solid, nor over a gap, which deep water is too. A `water` block is shallows they wade, and some doors open into it. */
export function standsClear(state: RoomStateDef, size: { width: number; depth: number }, at: { x: number; z: number }): boolean {
	if (Math.abs(at.x) > size.width / 2 - ROOM_FOR_HEIR || Math.abs(at.z) > size.depth / 2 - ROOM_FOR_HEIR) return false;
	const under = (b: RoomStateDef['blocks'][number], r: number) => Math.abs(at.x - b.x) < b.w / 2 + r && Math.abs(at.z - b.z) < b.d / 2 + r;
	return !state.blocks.some((b) => b.kind !== 'water' && b.kind !== 'plank' && under(b, b.kind === 'gap' ? 0 : ROOM_FOR_HEIR));
}

/** Where to put an heir who came in at `place`, or null when they can't be put there any more. */
export function spotFor(ctx: Pick<GameContext, 'kingdom'>, place: Place): { x: number; z: number } | null {
	const room = ROOMS[place.roomId];
	if (!room || (room.area === 'river' && !RIVER_OPEN)) return null;
	const door = room.doors.find((d) => d.id === place.doorId);
	if (place.doorId !== null && !door) return null;
	const at = door ? arrival(room, door) : { x: place.x, z: place.z };
	const state = room.states[ctx.kingdom.get().rooms[place.roomId]?.stateId ?? 'base'] ?? room.states.base;
	return standsClear(state, room.size, at) ? at : null;
}

/** Where the living heir's closed tab comes back to, or null when they start in the village: a new heir, a save from before #830, a spot nobody can stand on, or a room that keeps closing the tab. */
export function resumePoint(ctx: Pick<GameContext, 'kingdom' | 'options'>): Resumed | null {
	if (!ctx.options?.resume || ctx.options.room) return null;
	const { at, hearts, begun } = lifeOf(ctx.kingdom);
	if (!at || hearts === null || !begun || ctx.kingdom.tries >= TRIES) return null;
	const spot = spotFor(ctx, at);
	return spot && { roomId: at.roomId, doorId: at.doorId, at: spot, hearts };
}

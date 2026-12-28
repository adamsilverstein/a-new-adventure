import type { RoomId } from '@core/types';
import { ROOMS, START_ROOM, type RoomDef } from '../world/rooms';

/**
 * Whether the enemy `enemyId` (`<roomId>:<spawnId>`, as enemies/ ids them) is one of the room's
 * perched casters. Any state counts: a state change never moves a caster off its perch.
 */
export function isPerchedCaster(enemyId: string, roomId: RoomId, rooms: Record<RoomId, RoomDef> = ROOMS): boolean {
	const room = rooms[roomId];
	if (!room || !enemyId.startsWith(`${roomId}:`)) return false;
	const spawnId = enemyId.slice(roomId.length + 1);
	return Object.values(room.states).some((state) => state.spawns.some((s) => s.id === spawnId && s.kind === 'caster' && s.perch === true));
}

/** Whether `roomId` is the one that teaches Dash: a gap across it that only a dash clears. */
export function teachesDash(roomId: RoomId, rooms: Record<RoomId, RoomDef> = ROOMS): boolean {
	return rooms[roomId]?.onboarding === 'dash-gap';
}

/** The square, where every heir sets out. */
export const isDoorstep = (roomId: string | null): boolean => roomId === START_ROOM;

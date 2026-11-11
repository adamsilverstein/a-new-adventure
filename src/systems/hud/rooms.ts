import type { RoomId } from '@core/types';
import { ROOMS, type RoomDef } from '../world/rooms';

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

/** Seal ids (the `seal-stone` props) in the same area as `roomId`. */
export function areaSealIds(roomId: RoomId, rooms: Record<RoomId, RoomDef> = ROOMS): string[] {
	const area = rooms[roomId]?.area;
	if (!area) return [];
	const ids = new Set<string>();
	for (const room of Object.values(rooms)) {
		if (room.area !== area) continue;
		for (const prop of room.states.base.props) if (prop.kind === 'seal-stone') ids.add(prop.id);
	}
	return [...ids];
}

/** Whether a seal still stands in `roomId`'s area: the guardian resolved there has just opened the way to it. */
export function areaSealStands(roomId: RoomId, seals: Record<string, { broken: boolean } | undefined>, rooms: Record<RoomId, RoomDef> = ROOMS): boolean {
	return areaSealIds(roomId, rooms).some((id) => seals[id]?.broken !== true);
}

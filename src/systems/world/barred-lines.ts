import type { RoomId, RoomStateId } from '@core/types';
import type { RoomDef } from './rooms';

/**
 * The line for a door a room's state bars, where the general one ("something on the other
 * side has to change first") would be wrong. Keyed by the room and door whose state does the barring.
 */
export const BARRED_LINES: Readonly<Record<string, string>> = {
	// Barred only once the span is in the river: nothing behind it will change.
	'ruined-bridge/north': 'door.barred.bridge',
	// Barred by the water's depth, which the river or the bridge changes, not the room behind.
	'old-ford/south': 'door.barred.ford',
};

/** The string key a barred door answers with, from either side of it. */
export function barredLine(rooms: Record<RoomId, RoomDef>, roomId: RoomId, doorId: string, stateOf: (roomId: RoomId) => RoomStateId): string {
	const door = rooms[roomId]?.doors.find((d) => d.id === doorId);
	if (!door) return 'door.barred';
	for (const [id, side] of [[roomId, doorId], [door.to, door.toDoor]] as const) {
		const line = BARRED_LINES[`${id}/${side}`];
		if (line && rooms[id]?.states[stateOf(id)]?.blockedDoors?.includes(side)) return line;
	}
	return 'door.barred';
}

import type { RoomId, RoomStateId } from '@core/types';
import type { BlockDef, RoomDef } from './rooms';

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

/** Whether some state of `room` other than base opens `doorId`, which base bars (as `doorBlocked` reads it). */
function opensDoor(room: RoomDef | undefined, doorId: string): boolean {
	if (!room?.states.base?.blockedDoors?.includes(doorId)) return false;
	return Object.entries(room.states).some(([id, s]) => id !== 'base' && !s?.blockedDoors?.includes(doorId));
}

/** The string key a barred door answers with, from either side of it. */
export function barredLine(rooms: Record<RoomId, RoomDef>, roomId: RoomId, doorId: string, stateOf: (roomId: RoomId) => RoomStateId): string {
	const door = rooms[roomId]?.doors.find((d) => d.id === doorId);
	if (!door) return 'door.barred';
	for (const [id, side] of [[roomId, doorId], [door.to, door.toDoor]] as const) {
		const line = BARRED_LINES[`${id}/${side}`];
		if (line && rooms[id]?.states[stateOf(id)]?.blockedDoors?.includes(side)) return line;
	}
	// Only the heir's own room can open it (the ferry from the landing, the shortcut from the camp).
	if (opensDoor(rooms[roomId], doorId) && !opensDoor(rooms[door.to], door.toDoor)) return 'door.barred.here';
	return 'door.barred';
}

/** The shut gate to the castle, which M3b builds, and the seal in front of it. */
const CASTLE_GATE = { roomId: 'river-seal', blockId: 'portcullis', sealId: 'river-seal' };
/** How near its face a heir pushing north must be for the gate to answer, metres. */
const GATE_REACH = 0.9;

/** The castle gate, when the heir at `at` steers into it with its seal broken; else null. `move` is the stick, north negative y. */
export function atCastleGate(room: RoomDef, seals: Readonly<Record<string, { broken: boolean } | undefined>>, at: { x: number; z: number }, move: { x: number; y: number }): BlockDef | null {
	if (room.id !== CASTLE_GATE.roomId || !seals[CASTLE_GATE.sealId]?.broken || move.y > -0.5) return null;
	const gate = room.states.base?.blocks.find((b) => b.id === CASTLE_GATE.blockId);
	return gate && Math.abs(at.x - gate.x) < gate.w / 2 && at.z - (gate.z + gate.d / 2) < GATE_REACH ? gate : null;
}

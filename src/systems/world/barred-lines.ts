import type { RoomId, RoomStateId } from '@core/types';
import type { BlockDef, RoomDef } from './rooms';

/**
 * Why a door is barred and, where the family can do something about it, what. Read from both sides of the door, so
 * no line says "here". Keyed by the room and door whose state does the barring, `@` that state if only it has the reason.
 */
export const BARRED_LINES: Readonly<Record<string, string>> = {
	// Barred only once the span is in the river: nothing behind it will change.
	'ruined-bridge/north': 'door.barred.bridge',
	// Barred by the water's depth, which the river or the bridge changes, not the room behind.
	'old-ford/south': 'door.barred.ford',
	// The camp changes when an heir smashes and fights there (generation/rules.ts), and any change opens it.
	'woodcutter-camp/shortcut': 'door.barred.camp',
	// The same at the landing, until high water stays there for good.
	'ferry-landing/ferry': 'door.barred.ferry',
	'ferry-landing/ferry@flooded': 'door.barred.ferry.flooded',
};

/** The string key a barred door answers with, from either side of it. */
export function barredLine(rooms: Record<RoomId, RoomDef>, roomId: RoomId, doorId: string, stateOf: (roomId: RoomId) => RoomStateId): string {
	const door = rooms[roomId]?.doors.find((d) => d.id === doorId);
	if (!door) return 'door.barred';
	for (const [id, side] of [[roomId, doorId], [door.to, door.toDoor]] as const) {
		const state = stateOf(id);
		const line = BARRED_LINES[`${id}/${side}@${state}`] ?? BARRED_LINES[`${id}/${side}`];
		if (line && rooms[id]?.states[state]?.blockedDoors?.includes(side)) return line;
	}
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

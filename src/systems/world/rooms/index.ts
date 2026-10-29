import type { RoomId } from '@core/types';
import type { RoomDef } from './types';
import { village } from './village';
import { potCorridor } from './pot-corridor';

export type * from './types';

/** All rooms, keyed by id. world/ (#4) adds the rest of the ~8 rooms here, one file per room. */
export const ROOMS: Record<RoomId, RoomDef> = {
	[village.id]: village,
	[potCorridor.id]: potCorridor,
};

/** The room every run starts in. */
export const START_ROOM: RoomId = village.id;

/** Rooms that have at least one non-base state, i.e. candidates for a generation change. */
export function changeableRooms(rooms: Record<RoomId, RoomDef> = ROOMS): RoomDef[] {
	return Object.values(rooms).filter((r) => Object.keys(r.states).some((s) => s !== 'base'));
}

/** Data-integrity checks. Returns human-readable problems; empty means valid. */
export function validateRooms(rooms: Record<RoomId, RoomDef> = ROOMS): string[] {
	const problems: string[] = [];
	for (const [key, room] of Object.entries(rooms)) {
		if (key !== room.id) problems.push(`${key}: key does not match id ${room.id}`);
		for (const door of room.doors) {
			const target = rooms[door.to];
			if (!target) {
				problems.push(`${room.id}.${door.id}: leads to unknown room ${door.to}`);
				continue;
			}
			const back = target.doors.find((d) => d.id === door.toDoor);
			if (!back) problems.push(`${room.id}.${door.id}: ${door.to} has no door ${door.toDoor}`);
			else if (back.to !== room.id || back.toDoor !== door.id) {
				problems.push(`${room.id}.${door.id}: ${door.to}.${back.id} does not lead back`);
			}
		}
		const propIds = new Map<string, string>();
		for (const [stateId, state] of Object.entries(room.states)) {
			if (stateId !== 'base' && !state.tell) problems.push(`${room.id}/${stateId}: changed state needs a door tell`);
			for (const prop of state.props) {
				const seen = propIds.get(prop.id);
				if (seen && seen !== prop.kind) problems.push(`${room.id}: prop id ${prop.id} reused for a different kind`);
				propIds.set(prop.id, prop.kind);
			}
			for (const doorId of state.blockedDoors ?? []) {
				if (!room.doors.some((d) => d.id === doorId)) problems.push(`${room.id}/${stateId}: blocks unknown door ${doorId}`);
			}
		}
	}
	return problems;
}

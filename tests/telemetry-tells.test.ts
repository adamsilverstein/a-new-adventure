import { describe, expect, it } from 'vitest';
import { doorSpot } from '../src/systems/telemetry/index';
import { doorPosition } from '../src/systems/world/geometry';
import { ROOMS, TELL_BOARD_SKIP_M, tellBoardDoors } from '../src/systems/world/rooms';

/**
 * telemetry/ can't import world/'s geometry, so it repeats the door-tell spot rule
 * (#100). If either side changes, `tellsSeen` and the went-to-look gate metric drift
 * from what the heir actually saw; this keeps them in step.
 */
describe('telemetry and world agree on where tells are', () => {
	it('puts every door tell where world/ builds the door', () => {
		for (const room of Object.values(ROOMS)) {
			for (const door of room.doors) {
				const w = doorPosition(room, door);
				expect(doorSpot(room, door), `${room.id}.${door.id}`).toEqual({ x: w.x, z: w.z });
			}
		}
	});

	it('gives tell boards arms only for doors out of caption range', () => {
		for (const room of Object.values(ROOMS).filter((r) => r.tellBoard)) {
			for (const door of room.doors) {
				const w = doorPosition(room, door);
				const far = Math.hypot(w.x - room.tellBoard!.x, w.z - room.tellBoard!.z) >= TELL_BOARD_SKIP_M;
				expect(tellBoardDoors(room).includes(door), `${room.id}.${door.id}`).toBe(far);
			}
		}
		// The village board by the family house still carries all three of its doors.
		expect(tellBoardDoors(ROOMS.village!).map((d) => d.id).sort()).toEqual(ROOMS.village!.doors.map((d) => d.id).sort());
	});
});

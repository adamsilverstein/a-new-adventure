import { describe, expect, it } from 'vitest';
import { tellSpots } from '../src/systems/telemetry/tells';
import { doorPosition } from '../src/systems/world/geometry';
import { ROOMS, TELL_BOARD_SKIP_M, tellBoardDoors } from '../src/systems/world/rooms';

/** A tell board skips doors whose own caption already shows beside it; world/ builds and telemetry/ counts the same arms. */
describe('tell board arms', () => {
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

	it('counts in telemetry only the board arms world/ builds', () => {
		for (const room of Object.values(ROOMS).filter((r) => r.tellBoard)) {
			const changed = (id: string) => (Object.keys(ROOMS[id]?.states ?? {}).find((s) => s !== 'base') ?? 'base');
			const arms = tellSpots(room, ROOMS, changed).filter((s) => s.via === 'board').map((s) => s.roomId).sort();
			const built = tellBoardDoors(room).filter((d) => changed(d.to) !== 'base').map((d) => d.to).sort();
			expect(arms, room.id).toEqual(built);
		}
	});
});

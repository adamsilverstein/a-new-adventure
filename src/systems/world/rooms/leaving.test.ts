import { describe, expect, it } from 'vitest';
import { LEAVING, ROOMS, arrival, leaving } from '.';

const SPEED = 7;

describe('an heir on their way out', () => {
	const room = ROOMS['mushroom-ring']!;
	const door = arrival(room, room.doors[0]!);
	const inward = Math.sign(-door.z || -1);
	const at = (gap: number) => ({ x: door.x, z: door.z + inward * gap });

	it('is running for a door, and there within 2.5 seconds', () => {
		expect(leaving(room, at(5), { x: 0, z: -inward * SPEED })).toBe(true);
		expect(leaving({ ...room, doors: [room.doors[0]!] }, at(SPEED * LEAVING.seconds + 0.5), { x: 0, z: -inward * SPEED })).toBe(false);
		// Slowly, it takes longer.
		expect(leaving(room, at(5), { x: 0, z: -inward * 1.5 })).toBe(false);
	});

	it('is not one who stands still, crosses the room or comes from the door', () => {
		expect(leaving(room, at(5), { x: 0, z: 0 })).toBe(false);
		expect(leaving({ ...room, doors: [room.doors[0]!] }, at(5), { x: SPEED, z: 0 })).toBe(false);
		expect(leaving({ ...room, doors: [room.doors[0]!] }, at(5), { x: 0, z: inward * SPEED })).toBe(false);
	});
});

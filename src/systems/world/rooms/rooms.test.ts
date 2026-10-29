import { describe, expect, it } from 'vitest';
import { changeableRooms, ROOMS, START_ROOM, validateRooms } from '.';

describe('room data', () => {
	it('is internally consistent', () => {
		expect(validateRooms()).toEqual([]);
		expect(ROOMS[START_ROOM]).toBeDefined();
	});

	it('flags one-way doors and changed states without a tell', () => {
		const village = ROOMS.village!;
		const broken = {
			village: { ...village, doors: [{ id: 'east', side: 'east' as const, offset: 0, to: 'nowhere', toDoor: 'x' }] },
			bad: { ...village, id: 'bad', doors: [], states: { base: village.states.base, odd: { ...village.states.base } } },
		};
		const problems = validateRooms(broken);
		expect(problems.some((p) => p.includes('unknown room nowhere'))).toBe(true);
		expect(problems.some((p) => p.includes('needs a door tell'))).toBe(true);
	});

	it('lists rooms that can change between generations', () => {
		expect(changeableRooms().map((r) => r.id)).toContain('pot-corridor');
	});
});

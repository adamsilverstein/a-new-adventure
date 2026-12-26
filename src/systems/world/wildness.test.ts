import { describe, expect, it } from 'vitest';
import { ROOMS } from './rooms';
import { LANDMARKS, wildness } from './wildness';

describe('wildness', () => {
	it('grows from the village to the far end of the river', () => {
		expect(wildness('village')).toBe(0);
		expect(wildness('forest-edge')).toBeGreaterThan(wildness('well-yard'));
		expect(wildness('guardian-glade')).toBeGreaterThan(wildness('forest-edge'));
		expect(wildness('ruined-bridge')).toBe(1);
	});

	it('reaches every room', () => {
		for (const id of Object.keys(ROOMS)) if (id !== 'village') expect(wildness(id), id).toBeGreaterThan(0);
	});
});

describe('landmarks', () => {
	it('gives every wooded room one', () => {
		for (const room of Object.values(ROOMS)) if (room.area !== 'village') expect(LANDMARKS[room.id], room.id).toBeDefined();
	});

	it('never puts the same landmark in two rooms with a door between them', () => {
		const shared = Object.values(ROOMS).flatMap((room) =>
			room.doors.flatMap((door) => (LANDMARKS[room.id] ?? []).filter((mine) => mine && LANDMARKS[door.to]?.includes(mine)).map((mine) => `${room.id} and ${door.to}: ${mine}`)),
		);
		expect(shared).toEqual([]);
	});
});

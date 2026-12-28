import { describe, expect, it } from 'vitest';
import { atCastleGate, barredLine, BARRED_LINES } from './barred-lines';
import { doorBlocked, ROOMS } from './rooms';

const line = (roomId: string, doorId: string, states: Record<string, string> = {}) => barredLine(ROOMS, roomId, doorId, (id) => states[id] ?? 'base');

describe('barredLine: why a barred door is shut', () => {
	it('says the bridge has fallen, on the seal room door back to it', () => {
		const states = { 'ruined-bridge': 'fallen' };
		expect(doorBlocked(ROOMS, 'river-seal', 'base', 'south', 'fallen')).toBe(true);
		expect(line('river-seal', 'south', states)).toBe('door.barred.bridge');
		// The same door from the bridge's side.
		expect(line('ruined-bridge', 'north', states)).toBe('door.barred.bridge');
	});

	it('says the ford is too deep, on the toll house door and on the ford side of it, in base and in the flood', () => {
		for (const stateId of ['base', 'flooded']) {
			expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', stateId), stateId).toBe(true);
			expect(line('toll-house', 'ford', { 'old-ford': stateId }), stateId).toBe('door.barred.ford');
			expect(line('old-ford', 'south', { 'old-ford': stateId }), stateId).toBe('door.barred.ford');
		}
	});

	it('says what may clear the shortcut and bring the ferry back, from both sides of each door', () => {
		expect(line('forest-edge', 'shortcut')).toBe('door.barred.camp');
		expect(line('woodcutter-camp', 'shortcut')).toBe('door.barred.camp');
		expect(line('willow-gate', 'ferry')).toBe('door.barred.ferry');
		expect(line('ferry-landing', 'ferry')).toBe('door.barred.ferry');
	});

	it('promises no ferry once the landing has flooded, which nothing undoes', () => {
		const states = { 'ferry-landing': 'flooded' };
		// No state follows it.
		expect(Object.values(ROOMS['ferry-landing']!.states).some((s) => s?.from?.includes('flooded'))).toBe(false);
		for (const roomId of ['willow-gate', 'ferry-landing']) expect(line(roomId, 'ferry', states), roomId).toBe('door.barred.ferry.flooded');
	});

	it('has a reason for every door a state bars', () => {
		for (const room of Object.values(ROOMS)) {
			for (const [stateId, state] of Object.entries(room.states)) {
				for (const doorId of state?.blockedDoors ?? []) expect(line(room.id, doorId, { [room.id]: stateId }), `${room.id}/${stateId}/${doorId}`).not.toBe('door.barred');
			}
		}
	});

	it('names only doors a state can bar', () => {
		for (const key of Object.keys(BARRED_LINES)) {
			const [roomId, doorId, stateId] = key.split(/[/@]/) as [string, string, string?];
			const room = ROOMS[roomId];
			expect(room?.doors.some((d) => d.id === doorId), key).toBe(true);
			expect(Object.entries(room!.states).some(([id, s]) => (!stateId || id === stateId) && s?.blockedDoors?.includes(doorId)), key).toBe(true);
		}
	});
});

describe('atCastleGate', () => {
	const broken = { 'river-seal': { broken: true } };
	const north = { x: 0, y: -1 };

	it('answers an heir who pushes at the gate once the river seal is broken (#571)', () => {
		expect(atCastleGate(ROOMS['river-seal']!, broken, { x: 0, z: -6.9 }, north)?.id).toBe('portcullis');
	});

	it('says nothing before that, from afar, standing still, or in another room', () => {
		const room = ROOMS['river-seal']!;
		expect(atCastleGate(room, {}, { x: 0, z: -6.9 }, north)).toBeNull();
		expect(atCastleGate(room, broken, { x: 0, z: -4 }, north)).toBeNull();
		expect(atCastleGate(room, broken, { x: 4, z: -6.9 }, north)).toBeNull();
		expect(atCastleGate(room, broken, { x: 0, z: -6.9 }, { x: 0, y: 0 })).toBeNull();
		expect(atCastleGate(ROOMS['seal-stone']!, broken, { x: 0, z: -6.9 }, north)).toBeNull();
	});
});

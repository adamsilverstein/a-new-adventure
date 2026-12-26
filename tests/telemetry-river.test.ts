import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/bus';
import type { GameEvents } from '../src/core/events';
import { vec3 } from '../src/core/types';
import { TELL_LEAD_MS, TROLL_SLAM_CUE, TROLL_STUCK_CUE, TROLL_WINDUPS, TelemetryRecorder } from '../src/systems/telemetry/recorder';
import { gateSummary, perchedCasters, riverRoute, riverSummary } from '../src/systems/telemetry/report';
import { tellSpots } from '../src/systems/telemetry/tells';
import { RIVER_ROOMS, RIVER_SETS, ROOMS } from '../src/systems/world/rooms';

/** Every changed river state with a tell, seen from each room with a door into it. */
const cases = RIVER_ROOMS.flatMap((room) =>
	Object.entries(room.states)
		.filter(([stateId, state]) => stateId !== 'base' && state.tell)
		.flatMap(([stateId]) => Object.values(ROOMS).filter((from) => from.doors.some((d) => d.to === room.id)).map((from) => [`${room.id} ${stateId}, from ${from.id}`, room, stateId, from] as const)),
);

// 15-m3-brief.md, Telemetry: the half-B gate counters cover river rooms.
describe('the half-B counters cover river rooms', () => {
	it('has changed river states to look at', () => {
		expect(cases.length).toBeGreaterThanOrEqual(RIVER_ROOMS.length);
	});

	it.each(cases)('%s: a heir who stops at the door tell and walks in is counted as going to look', (_, room, stateId, from) => {
		const spots = tellSpots(from, ROOMS, (id) => (id === room.id ? stateId : 'base'));
		const spot = spots.find((s) => s.roomId === room.id && s.via === 'door');
		expect(spot, 'a door tell for the changed room').toBeDefined();
		// The icon hangs inside the room the heir stands in.
		expect(Math.abs(spot!.x)).toBeLessThanOrEqual(from.size.width / 2);
		expect(Math.abs(spot!.z)).toBeLessThanOrEqual(from.size.depth / 2);

		const bus = new EventBus<GameEvents>();
		let now = 0;
		const rec = new TelemetryRecorder(
			bus,
			{
				pouch: () => 0,
				dashing: () => false,
				bankHere: () => false,
				moving: () => false,
				enemyKind: () => undefined,
				changedRooms: () => [],
				tells: () => spots,
				doorCount: (id) => ROOMS[id]?.doors.length ?? 0,
				hearts: () => ({ hearts: 3, max: 3 }),
				route: riverRoute,
				perchedCasters,
				riverTurn: () => null,
				danger: () => 0,
			},
			{ now: () => now, iso: () => new Date(now).toISOString() },
			{ sessionId: 's', kingdomId: 'k', seed: 1 },
		);
		bus.emit('generation:started', { generation: 2, heirName: 'B', changedRooms: [room.id] });
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'B' });
		bus.emit('room:entered', { roomId: from.id, stateId: 'base', fromRoomId: null, doorId: null, spawn: vec3() });
		rec.step(vec3(spot!.x, 0, spot!.z));
		now += TELL_LEAD_MS;
		bus.emit('room:exited', { roomId: from.id });
		bus.emit('room:entered', { roomId: room.id, stateId, fromRoomId: from.id, doorId: null, spawn: vec3() });
		rec.touch();

		expect(gateSummary(rec.session)).toMatchObject({ wentToLook: true, runsWithChanges: 1, runsThatLooked: 1, changedRoomsEntered: 1, changedRoomsEnteredAfterTell: 1 });
		expect(riverSummary([rec.session]).changedRooms).toEqual({ runsWithChanges: 1, runsThatLooked: 1, offered: 1, entered: 1, enteredAfterTell: 1 });
	});
});

describe('river routes and perches read the real rooms', () => {
	it('puts every set A and set B room but the fork on a route', () => {
		for (const id of RIVER_SETS.a) expect(riverRoute(id), id).toBe(id === 'willow-gate' ? null : 'south-bank');
		for (const id of RIVER_SETS.b) expect(riverRoute(id), id).toBe('islands');
		expect(ROOMS['old-ford']?.area).toBe('river');
		expect(riverRoute('old-ford')).toBe('ford');
	});

	it('finds the perched casters the river rooms post', () => {
		expect(perchedCasters('reed-shallows', 'base')).toBeGreaterThan(0);
		expect(perchedCasters('village', 'base')).toBe(0);
		expect(perchedCasters('reed-shallows', 'no-such-state')).toBe(0);
		expect(RIVER_ROOMS.filter((r) => perchedCasters(r.id, 'base') > 0).length).toBeGreaterThanOrEqual(2);
	});
});

// Systems can't import each other, and the bus doesn't name a guardian's attack: telemetry reads the troll's moves off its cues.
describe('the troll cues telemetry counts moves by', () => {
	const guardian = readFileSync(new URL('../src/systems/guardian/index.ts', import.meta.url), 'utf8');

	it.each([...Object.keys(TROLL_WINDUPS), TROLL_SLAM_CUE, TROLL_STUCK_CUE])('guardian/ still plays %s', (cue) => {
		expect(guardian).toContain(`'${cue}'`);
	});
});

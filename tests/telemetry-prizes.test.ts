import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { vec3 } from '@core/types';
import { PRIZE_PREFIX, TelemetryRecorder } from '../src/systems/telemetry/recorder';
import { ROOMS, type PropKind } from '../src/systems/world/rooms';

/** The chest:opened kind world/build.ts emits for each chest prop kind. */
const OPENED_KIND: Partial<Record<PropKind, GameEvents['chest:opened']['kind']>> = { chest: 'normal', 'hidden-chest': 'hidden', 'inherited-chest': 'inherited' };

// Every real prize from world/rooms/prizes.ts (#116), as the rooms carry them.
const prizes = Object.values(ROOMS).flatMap((room) =>
	Object.entries(room.states).flatMap(([stateId, state]) => state.props.filter((p) => p.prize).map((prop) => [`${room.id}/${stateId}/${prop.id}`, room.id, prop] as const)),
);

// Telemetry's e2e fakes the chest:opened event, so this pins it to the prizes world/ actually builds.
describe('telemetry counts every real prize chest', () => {
	it('finds the prizes', () => {
		expect(prizes.length).toBeGreaterThan(10);
	});

	it('names only prizes with the prize prefix', () => {
		const named = Object.values(ROOMS).flatMap((room) => Object.values(room.states).flatMap((s) => s.props.filter((p) => p.id.startsWith(PRIZE_PREFIX))));
		expect(named.every((p) => p.prize)).toBe(true);
	});

	it.each(prizes)('%s', (_, roomId, prop) => {
		expect(prop.id.startsWith(PRIZE_PREFIX)).toBe(true);
		const kind = OPENED_KIND[prop.kind];
		expect(kind, `${prop.kind} opens as a chest`).toBeDefined();

		const bus = new EventBus<GameEvents>();
		const rec = new TelemetryRecorder(
			bus,
			{ pouch: () => 0, dashing: () => false, bankHere: () => false, moving: () => false, enemyKind: () => undefined, changedRooms: () => [], tells: () => [], doorCount: () => 2, hearts: () => ({ hearts: 3, max: 3 }), route: () => null, perchedCasters: () => 0, riverTurn: () => null, danger: () => 0 },
			{ now: () => 0, iso: () => new Date(0).toISOString() },
			{ sessionId: 's', kingdomId: 'k', seed: 1 },
		);
		bus.emit('generation:started', { generation: 2, heirName: 'B', changedRooms: [roomId] });
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'B' });
		bus.emit('chest:opened', { chestId: prop.id, kind: kind!, roomId, position: vec3(prop.x, 0, prop.z) });
		expect(rec.session.runs[0]!.prizesInChangedRooms).toBe(1);
	});
});

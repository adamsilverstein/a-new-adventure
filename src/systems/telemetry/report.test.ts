import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { vec3 } from '@core/types';
import { TelemetryRecorder } from './recorder';
import { buildExport, gateSummary } from './report';
import { exportFilename } from './export';

function twoRunSession({ dashSmash, look, play, cont = true }: { dashSmash: boolean; look: boolean; play: boolean; cont?: boolean }) {
	const bus = new EventBus<GameEvents>();
	let now = 0;
	let moving = false;
	const rec = new TelemetryRecorder(
		bus,
		{ pouch: () => 0, dashing: () => false, bankHere: () => false, moving: () => moving, enemyKind: () => undefined },
		{ now: () => now, iso: () => new Date(now).toISOString() },
		{ sessionId: 's', kingdomId: 'k', seed: 1 },
	);
	const enter = (roomId: string, stateId = 'base') => bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: vec3() });

	bus.emit('generation:started', { generation: 1, heirName: 'A', changedRooms: [] });
	bus.emit('run:started', { runId: 'r1', generation: 1, heirName: 'A' });
	enter('village');
	now += 4000;
	if (dashSmash) {
		bus.emit('player:dash', { from: vec3(), direction: vec3(1) });
		bus.emit('breakable:smashed', { id: 'p', kind: 'pot', roomId: 'village', position: vec3(), direction: vec3(1) });
	}
	now += 1000;
	bus.emit('player:died', { position: vec3(), roomId: 'village', sourceId: 'debug' });
	bus.emit('run:ended', { runId: 'r1', cause: 'died', durationMs: 5000 });
	now += 5000;
	if (!cont) {
		rec.touch();
		return rec.session;
	}
	bus.emit('run:continue', { generation: 2 });
	bus.emit('generation:started', { generation: 2, heirName: 'B', changedRooms: ['pot-corridor'] });
	bus.emit('run:started', { runId: 'r2', generation: 2, heirName: 'B' });
	enter('village');
	if (play) {
		now += 1500;
		moving = true;
		rec.step(vec3());
	}
	if (look) {
		now += 2000;
		enter('pot-corridor', 'collapsed');
	}
	rec.touch();
	return rec.session;
}

describe('gateSummary', () => {
	it('reports a full Go session', () => {
		const gate = gateSummary(twoRunSession({ dashSmash: true, look: true, play: true }));
		expect(gate).toMatchObject({
			dashSmashed: true,
			firstDashSmash: { sessionRun: 1, msIntoRun: 4000, msIntoSession: 4000 },
			continuePressed: true,
			deathToContinueMs: 5000,
			endedWithoutContinue: false,
			secondRunStarted: true,
			secondRunEngaged: true,
			secondRunRoomsEntered: 1,
			deathToSecondRunInputMs: 6500,
			wentToLook: true,
			firstChangedRoomVisit: { sessionRun: 2, roomId: 'pot-corridor', msIntoRun: 3500 },
		});
	});

	it('reports an auto-started but unplayed run 2', () => {
		const gate = gateSummary(twoRunSession({ dashSmash: false, look: false, play: false }));
		expect(gate).toMatchObject({ dashSmashed: false, firstDashSmash: null, secondRunStarted: true, secondRunEngaged: false, secondRunRoomsEntered: 0, deathToSecondRunInputMs: null, wentToLook: false });
	});

	it('does not count run 2 as engaged when the heir never leaves the start room', () => {
		const gate = gateSummary(twoRunSession({ dashSmash: false, look: false, play: true }));
		expect(gate).toMatchObject({ secondRunEngaged: false, secondRunRoomsEntered: 0, deathToSecondRunInputMs: 6500 });
	});

	it('reports a session that ended at the Continue prompt', () => {
		const gate = gateSummary(twoRunSession({ dashSmash: false, look: false, play: false, cont: false }));
		expect(gate).toMatchObject({ continuePressed: false, deathToContinueMs: null, endedWithoutContinue: true, secondRunStarted: false });
	});

	it('wraps sessions in a versioned export with totals', () => {
		const data = buildExport([twoRunSession({ dashSmash: true, look: false, play: true })], '2026-10-28T14:03:11.000Z');
		expect(data).toMatchObject({ schema: 'ana-telemetry', version: 1, exportedAt: '2026-10-28T14:03:11.000Z' });
		expect(data.sessions[0]?.runCount).toBe(2);
		expect(data.sessions[0]?.totalRunMs).toBe(6500);
		expect(JSON.parse(JSON.stringify(data))).toEqual(data);
		expect(exportFilename(data.exportedAt)).toBe('ana-telemetry-2026-10-28T14-03-11.json');
	});
});

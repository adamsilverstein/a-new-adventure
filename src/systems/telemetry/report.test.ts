import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { vec3 } from '@core/types';
import { TelemetryRecorder, normalizeRun } from './recorder';
import { buildExport, difficultyTargets, gateSummary, heirRuns } from './report';
import type { RunRecord, SessionRecord } from './schema';
import { exportFilename } from './export';

function twoRunSession({ dashSmash, look, play, cont = true }: { dashSmash: boolean; look: boolean; play: boolean; cont?: boolean }) {
	const bus = new EventBus<GameEvents>();
	let now = 0;
	let moving = false;
	const rec = new TelemetryRecorder(
		bus,
		{ pouch: () => 0, dashing: () => false, bankHere: () => false, moving: () => moving, enemyKind: () => undefined, changedRooms: () => [], tells: () => [], doorCount: () => 2 },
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
			firstChangedRoomVisit: { sessionRun: 2, roomId: 'pot-corridor', msIntoRun: 3500, sawTell: false },
			runsWithChanges: 1,
			runsThatLooked: 1,
			changedRoomsOffered: 1,
			changedRoomsEntered: 1,
			changedRoomsEnteredAfterTell: 0,
			prizesOpenedInChangedRooms: 0,
			runsThatOpenedAPrize: 0,
			foundPrize: false,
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
		expect(data).toMatchObject({ schema: 'ana-telemetry', version: 2, exportedAt: '2026-10-28T14:03:11.000Z' });
		expect(data.sessions[0]?.runCount).toBe(2);
		expect(data.sessions[0]?.totalRunMs).toBe(6500);
		expect(JSON.parse(JSON.stringify(data))).toEqual(data);
		expect(exportFilename(data.exportedAt)).toBe('ana-telemetry-2026-10-28T14-03-11.json');
	});
});

describe('gateSummary prizes', () => {
	it('sums prize chests opened in changed rooms over the heirs who had changes', () => {
		const run = (generation: number, changedRooms: string[], prizes: number) =>
			normalizeRun({ generation, sessionRun: generation, changedRooms, changedRoomsEntered: [], rooms: [], counts: {}, timeline: [], prizesInChangedRooms: prizes, decisions: { banked: 0, pushedOn: 0, returnedWithCoins: 0 } } as unknown as RunRecord);
		const session: SessionRecord = { sessionId: 's', startedAt: '', lastActiveAt: '', kingdomId: 'k', seed: 1, activeMs: 0, pausedMs: 0, runs: [run(1, [], 0), run(2, ['fallen-oak'], 1), run(3, ['swarm-hive', 'chapel'], 2), run(4, ['thorn-maze'], 0)] };
		expect(gateSummary(session)).toMatchObject({ runsWithChanges: 3, prizesOpenedInChangedRooms: 3, runsThatOpenedAPrize: 2, foundPrize: true });
		expect(gateSummary({ ...session, runs: [run(1, [], 0), run(2, ['fallen-oak'], 0)] })).toMatchObject({ foundPrize: false, prizesOpenedInChangedRooms: 0 });
	});

	it('joins a reloaded heir\'s prizes', () => {
		const a = normalizeRun({ generation: 2, abandoned: true, cause: 'quit', changedRooms: ['fallen-oak'], changedRoomsEntered: [], rooms: [], counts: {}, loot: { banked: 0, bankVisits: 0, lostToRelic: 0, picked: 0 }, prizesInChangedRooms: 1 } as unknown as RunRecord);
		const b = normalizeRun({ generation: 2, cause: 'died', changedRooms: ['fallen-oak'], changedRoomsEntered: [], rooms: [], counts: {}, loot: { banked: 0, bankVisits: 0, lostToRelic: 0, picked: 0 }, prizesInChangedRooms: 1 } as unknown as RunRecord);
		const [heir] = heirRuns([{ sessionId: 's', startedAt: '', lastActiveAt: '', kingdomId: 'k', seed: 1, activeMs: 0, pausedMs: 0, runs: [a, b] }]);
		expect(heir!.prizesInChangedRooms).toBe(2);
	});
});

describe('gateSummary choices (#16)', () => {
	it('averages route picks and skipped fights per run, and keeps decisionsPerRun as banks plus push-ons', () => {
		const run = (sessionRun: number, decisions: object) => normalizeRun({ sessionRun, changedRooms: [], changedRoomsEntered: [], rooms: [], counts: {}, timeline: [], decisions } as unknown as RunRecord);
		const session: SessionRecord = {
			sessionId: 's',
			startedAt: '',
			lastActiveAt: '',
			kingdomId: 'k',
			seed: 1,
			activeMs: 0,
			pausedMs: 0,
			runs: [
				// Recorded before #16: no route or fight fields.
				run(1, { banked: 1, pushedOn: 0, returnedWithCoins: 0 }),
				run(2, { banked: 1, pushedOn: 1, returnedWithCoins: 0, routePicks: 3, routes: [], fightsSkipped: 2, skipped: [] }),
			],
		};
		expect(gateSummary(session)).toMatchObject({ decisionsPerRun: 1.5, routePicksPerRun: 1.5, fightsSkippedPerRun: 1, choicesPerRun: 4 });
		expect(session.runs[0]!.decisions).toMatchObject({ routePicks: 0, routes: [], fightsSkipped: 0, skipped: [] });
	});
});

describe('difficultyTargets', () => {
	const MIN = 60_000;
	let n = 0;
	/** A finished run with only the fields the targets read. */
	const run = (over: Partial<RunRecord> & { minutes?: number; banked?: number; lost?: number; hits?: [string, number][]; outcome?: string; met?: boolean } = {}): RunRecord => {
		n++;
		const r = normalizeRun({
			runId: `r${n}`,
			cause: 'died',
			activeMs: (over.minutes ?? 12) * MIN,
			death: over.cause === 'banked' ? null : { roomId: 'x' },
			loot: { banked: over.banked ?? 0, bankVisits: over.banked ? 1 : 0, lostToRelic: over.lost ?? 0 },
			rooms: (over.hits ?? []).map(([roomId, hitsTaken]) => ({ roomId, hitsTaken, durationMs: 1000 })),
			changedRooms: [],
			changedRoomsEntered: [],
			counts: {},
		} as unknown as RunRecord);
		if (over.met) r.guardian.attempts = 1;
		if (over.outcome) r.guardian.outcomes.push({ guardianId: 'old-stag', outcome: over.outcome, msIntoRun: 0 });
		return Object.assign(r, over.changedRooms ? { changedRooms: over.changedRooms, changedRoomsEntered: over.changedRoomsEntered ?? [] } : {}, over.cause ? { cause: over.cause } : {});
	};
	const session = (runs: RunRecord[], kingdomId = 'k'): SessionRecord => ({ sessionId: 's', startedAt: '', lastActiveAt: '', kingdomId, seed: 1, activeMs: 0, pausedMs: 0, runs });
	const byId = (sessions: SessionRecord[]) => Object.fromEntries(difficultyTargets(sessions).map((t) => [t.id, t]));

	it('has no data, rather than a miss, for an empty export', () => {
		const t = difficultyTargets([]);
		expect(t.map((x) => x.id)).toEqual(['run-length', 'first-run-length', 'deaths-before-guardian', 'bank-rate', 'relic-to-bank', 'forest-hits-first-visit', 'changed-rooms-entered', 'guardian-outcomes']);
		expect(t.every((x) => x.met === null && x.value === null)).toBe(true);
	});

	it('checks a three-generation family that hits every target', () => {
		const t = byId([
			session([
				run({ minutes: 5, banked: 30, lost: 10, hits: [['forest-edge', 1], ['bramble-path', 0], ['village', 4]] }),
				run({ minutes: 12, lost: 10, hits: [['forest-edge', 5], ['ember-hollow', 1]], changedRooms: ['pot-corridor'], changedRoomsEntered: [{ roomId: 'pot-corridor', msIntoRun: 1, sawTell: true }] }),
				run({ minutes: 14, banked: 20, met: true, outcome: 'spared', hits: [['mossy-bridge', 2]], changedRooms: ['chapel'], changedRoomsEntered: [{ roomId: 'chapel', msIntoRun: 1, sawTell: false }] }),
				run({ minutes: 13, met: true, outcome: 'slain' }),
			]),
		]);
		expect(t['run-length']).toMatchObject({ value: 12.5, met: true });
		expect(t['first-run-length']).toMatchObject({ value: 5, met: true });
		expect(t['deaths-before-guardian']).toMatchObject({ value: 2, met: true });
		expect(t['bank-rate']).toMatchObject({ value: 0.5, met: true, detail: '2 of 4 ended runs' });
		expect(t['relic-to-bank']).toMatchObject({ value: 0.4, met: true });
		// Only first visits to forest rooms: forest-edge (1), bramble-path (0), ember-hollow (1), mossy-bridge (2).
		expect(t['forest-hits-first-visit']).toMatchObject({ value: 1, met: true, detail: '4 first visits' });
		expect(t['changed-rooms-entered']).toMatchObject({ value: 1, met: true, detail: '2 of 2 ended runs with changed rooms' });
		expect(t['guardian-outcomes']).toMatchObject({ value: 'slain, spared', met: true });
	});

	it('flags misses: short runs, no banking, a heir who ignored the changes', () => {
		const t = byId([session([run({ minutes: 2, lost: 40 }), run({ minutes: 3, changedRooms: ['chapel'] }), run({ minutes: 3, met: true, outcome: 'slain' })])]);
		expect(t['run-length']).toMatchObject({ value: 3, met: false });
		expect(t['first-run-length']).toMatchObject({ value: 2, met: false });
		expect(t['deaths-before-guardian']).toMatchObject({ value: 2, met: true });
		expect(t['bank-rate']).toMatchObject({ value: 0, met: false });
		expect(t['relic-to-bank']).toMatchObject({ value: 'none banked', met: false });
		expect(t['changed-rooms-entered']).toMatchObject({ value: 0, met: false });
		expect(t['guardian-outcomes']).toMatchObject({ value: 'slain', met: false });
	});

	it('counts a forest room\'s first visit once per kingdom across sessions', () => {
		const t = byId([session([run({ hits: [['forest-edge', 3]] })]), session([run({ hits: [['forest-edge', 0]] })]), session([run({ hits: [['forest-edge', 1]] })], 'other')]);
		expect(t['forest-hits-first-visit']).toMatchObject({ value: 2, detail: '2 first visits' });
	});

	it('joins a reloaded heir into one run, so a look before the reload still counts', () => {
		const before = run({ minutes: 6, changedRooms: ['chapel'], changedRoomsEntered: [{ roomId: 'chapel', msIntoRun: 1, sawTell: true }] });
		Object.assign(before, { generation: 2, cause: 'quit', abandoned: true, death: null });
		const after = run({ minutes: 5, changedRooms: ['chapel'], banked: 10 });
		after.generation = 2;
		const first = run({ minutes: 4 });
		first.generation = 1;
		const t = byId([session([first, before]), session([after])]);
		expect(heirRuns([session([first, before]), session([after])])).toHaveLength(2);
		expect(t['changed-rooms-entered']).toMatchObject({ value: 1, met: true, detail: '1 of 1 ended runs with changed rooms' });
		expect(t['run-length']).toMatchObject({ value: 7.5 });
		expect(t['bank-rate']).toMatchObject({ detail: '1 of 2 ended runs' });
	});

	it('keeps runs apart when the earlier one ended normally', () => {
		const a = run({ cause: 'banked', banked: 5 });
		const b = run({});
		a.generation = b.generation = 1;
		expect(heirRuns([session([a, b])])).toHaveLength(2);
	});

	it('goes into the export', () => {
		expect(buildExport([], 'now').targets).toHaveLength(8);
	});
});

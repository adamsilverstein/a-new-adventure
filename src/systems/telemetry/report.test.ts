import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { vec3 } from '@core/types';
import { TelemetryRecorder, normalizeRun } from './recorder';
import { buildExport, difficultyTargets, gateSummary, heirRuns, riverRoute, riverSummary } from './report';
import type { RunRecord, SessionRecord } from './schema';
import { exportFilename } from './export';

function twoRunSession({ dashSmash, look, play, cont = true }: { dashSmash: boolean; look: boolean; play: boolean; cont?: boolean }) {
	const bus = new EventBus<GameEvents>();
	let now = 0;
	let moving = false;
	const rec = new TelemetryRecorder(
		bus,
		{ pouch: () => 0, dashing: () => false, bankHere: () => false, moving: () => moving, enemyKind: () => undefined, changedRooms: () => [], tells: () => [], doorCount: () => 2, hearts: () => ({ hearts: 3, max: 3 }), route: () => null, perchedCasters: () => 0, riverTurn: () => null, danger: () => 0 },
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
		expect(data).toMatchObject({ schema: 'ana-telemetry', version: 3, exportedAt: '2026-10-28T14:03:11.000Z' });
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

	it('joins a reloaded heir\'s danger levels', () => {
		const half = (start: number, end: number, abandoned: boolean) =>
			normalizeRun({ generation: 2, abandoned, danger: { start, end }, changedRooms: [], changedRoomsEntered: [], rooms: [], counts: {}, loot: { banked: 0, bankVisits: 0, lostToRelic: 0, picked: 0 } } as unknown as RunRecord);
		const [heir] = heirRuns([{ sessionId: 's', startedAt: '', lastActiveAt: '', kingdomId: 'k', seed: 1, activeMs: 0, pausedMs: 0, runs: [half(0, 1, true), half(1, 2, false)] }]);
		expect(heir!.danger).toEqual({ start: 0, end: 2 });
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
		expect(t.map((x) => x.id)).toEqual([
			'run-length',
			'first-run-length',
			'deaths-before-guardian',
			'bank-rate',
			'relic-to-bank',
			'forest-hits-first-visit',
			'changed-rooms-entered',
			'guardian-outcomes',
			'river-runs-before-troll',
			'river-hits-first-visit',
			'troll-fight-length',
			'troll-fight-shape',
			'troll-outcomes',
			'deflects-per-run',
			'river-changed-rooms-entered',
			'toll-or-fight',
		]);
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
		expect(buildExport([], 'now').targets).toHaveLength(16);
	});
});

describe('the M3a report', () => {
	const MIN = 60_000;
	const TROLL = 'ruined-bridge:troll';

	/** One kingdom's page load, played through the bus. River routes come from the real room sets. */
	function play(kingdomId: string) {
		const bus = new EventBus<GameEvents>();
		const state = { now: 0, pouch: 0, hearts: 3 };
		const rec = new TelemetryRecorder(
			bus,
			{
				pouch: () => state.pouch,
				dashing: () => false,
				bankHere: () => false,
				moving: () => false,
				enemyKind: () => undefined,
				changedRooms: () => [],
				tells: () => [],
				doorCount: () => 2,
				hearts: () => ({ hearts: state.hearts, max: 3 }),
				route: riverRoute,
				perchedCasters: (roomId) => (roomId === 'reed-shallows' ? 2 : 0),
				riverTurn: () => null,
				danger: () => 0,
			},
			{ now: () => state.now, iso: () => new Date(state.now).toISOString() },
			{ sessionId: kingdomId, kingdomId, seed: 1 },
		);
		const start = (generation: number, changedRooms: string[] = [], flood: string[] = []) => {
			bus.emit('generation:started', { generation, heirName: `Heir ${generation}`, changedRooms });
			if (flood.length) bus.emit('region:event', { area: 'river', kind: 'flood', generation, rooms: flood });
			bus.emit('run:started', { runId: `${kingdomId}-${generation}`, generation, heirName: `Heir ${generation}` });
			state.hearts = 3;
			state.pouch = 0;
		};
		const enter = (roomId: string, hits = 0, stateId = 'base') => {
			bus.emit('room:exited', { roomId: 'x' });
			bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: vec3() });
			for (let i = 0; i < hits; i++) bus.emit('player:damaged', { amount: 0.5, hearts: 2, maxHearts: 3, sourceId: `${roomId}:r1`, position: vec3() });
		};
		const meetTroll = (disposition: 'wary' | 'friendly' = 'wary') => {
			enter('ruined-bridge');
			bus.emit('guardian:encountered', { guardianId: 'troll', roomId: 'ruined-bridge', disposition, generation: 1 });
		};
		/** A fight to the kneel: `slams` clubs, one of them stuck, `hits` of them on the heir. */
		const fight = (seconds: number, slams: number, hits: number) => {
			bus.emit('enemy:telegraph', { id: TROLL, position: vec3(), durationMs: 1000 });
			bus.emit('combat:hit', { attackerId: 'player', targetId: TROLL, team: 'enemy', amount: 1, position: vec3() });
			for (let i = 0; i < slams; i++) {
				bus.emit('fx:sound', { cue: 'troll-heave' });
				bus.emit('fx:sound', { cue: 'troll-slam' });
				if (i < hits) {
					state.hearts -= 0.5;
					bus.emit('player:damaged', { amount: 0.5, hearts: state.hearts, maxHearts: 3, sourceId: TROLL, position: vec3() });
				} else if (i === hits) bus.emit('fx:sound', { cue: 'troll-stuck' });
			}
			state.now += seconds * 1000;
			bus.emit('guardian:yielded', { guardianId: 'troll', roomId: 'ruined-bridge', position: vec3() });
		};
		const resolve = (outcome: 'spared' | 'slain' | 'paid' | 'passed') => bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome, generation: 1 });
		const end = (minutes: number, diedIn?: string) => {
			state.now += minutes * MIN;
			if (diedIn) bus.emit('player:died', { position: vec3(), roomId: diedIn, sourceId: `${diedIn}:r1` });
			bus.emit('run:ended', { runId: 'x', cause: diedIn ? 'died' : 'banked', durationMs: 1 });
		};
		return { bus, rec, state, start, enter, meetTroll, fight, resolve, end };
	}

	/** Four heirs reach the river; the third meets the troll and spares it, the fourth is let past. A second tester pays. */
	function family(): SessionRecord[] {
		const a = play('k');
		a.start(1);
		a.enter('village');
		a.enter('forest-edge', 1);
		a.enter('willow-gate');
		a.enter('reed-shallows', 2);
		a.bus.emit('projectile:swatted', { id: 'c#1', position: vec3() });
		a.end(11, 'reed-shallows');

		a.start(2, ['reed-shallows', 'weir', 'pot-corridor'], ['reed-shallows', 'weir']);
		a.bus.emit('item:granted', { itemId: 'ferry-token', source: 'chest' });
		a.enter('willow-gate', 1);
		a.enter('reed-shallows', 0, 'flooded');
		a.bus.emit('projectile:deflected', { id: 'c#2', position: vec3() });
		a.bus.emit('combat:hit', { attackerId: 'deflect:c#2', targetId: 'reed-shallows:caster-spit', team: 'enemy', amount: 2, position: vec3() });
		a.enter('stepping-stones', 1);
		a.end(12, 'stepping-stones');

		a.start(3, ['mill-race']);
		a.enter('willow-gate');
		a.enter('stepping-stones', 3);
		a.enter('bridge-foot', 2);
		a.state.pouch = 12;
		a.meetTroll();
		a.bus.emit('pouch:refused', { requestId: 't', coins: 30, reason: 'toll', pouch: 12 });
		a.fight(31, 3, 2);
		a.resolve('spared');
		a.bus.emit('waystone:lit', { waystoneId: 'ws-river', roomId: 'river-seal', generation: 3 });
		a.bus.emit('item:granted', { itemId: 'river-charm', source: 'relic' });
		a.end(14);

		a.start(4);
		a.bus.emit('waystone:travel', { from: 'ws-village', to: 'ws-river' });
		a.enter('river-seal');
		a.meetTroll('friendly');
		a.resolve('passed');
		a.enter('old-ford');
		a.bus.emit('item:granted', { itemId: 'bridge-iron', source: 'gift' });
		a.end(13);
		a.rec.touch();

		const b = play('k2');
		b.start(1);
		b.enter('heron-island', 1);
		b.state.pouch = 45;
		b.meetTroll();
		b.bus.emit('guardian:toll', { guardianId: 'troll', roomId: 'ruined-bridge', coins: 30, generation: 1 });
		b.resolve('paid');
		b.end(10);
		b.rec.touch();
		return [a.rec.session, b.rec.session];
	}

	it('sorts river rooms into the south bank, the islands and the ford', () => {
		expect(['willow-gate', 'reed-shallows', 'toll-house', 'stepping-stones', 'otter-holt', 'bridge-foot', 'ruined-bridge', 'old-ford', 'river-seal', 'village'].map(riverRoute)).toEqual([null, 'south-bank', 'south-bank', 'islands', 'islands', null, null, 'ford', null, null]);
	});

	it('sums the M3a counters over every heir', () => {
		const river = riverSummary(family());
		expect(river).toMatchObject({
			riverRuns: 5,
			trollResults: { spared: 1, passed: 1, paid: 1 },
			toll: { paid: 1, coins: 30, refused: 1 },
			deflects: { swatted: 1, returned: 1, landed: 1, runsWithPerched: 2, runsThatDeflected: 1 },
			routes: { 'south-bank': 2, islands: 3, ford: 1 },
			turns: { offered: 1, seen: 1, byKind: { flood: 1 } },
			waystones: { lit: 1, uses: 1, runsThatTravelled: 1 },
			itemsByGeneration: [
				{ generation: 2, heir: 'Heir 2', items: ['ferry-token'] },
				{ generation: 3, heir: 'Heir 3', items: ['river-charm'] },
				{ generation: 4, heir: 'Heir 4', items: ['bridge-iron'] },
			],
			// River rooms only: pot-corridor changed too, and is left to the session's gate block.
			changedRooms: { runsWithChanges: 2, runsThatLooked: 1, offered: 3, entered: 1, enteredAfterTell: 0 },
		});
		expect(river.troll.map((t) => [t.generation, t.disposition, t.result, t.pouchAtPost, t.tollPaid, t.fights.length])).toEqual([
			[3, 'wary', 'spared', 12, 0, 1],
			[4, 'friendly', 'passed', 0, 0, 0],
			[1, 'wary', 'paid', 45, 30, 0],
		]);
		expect(river.troll[0]!.fights[0]).toMatchObject({ kneelMs: 31000, moves: { slam: 3, stuck: 1 }, landed: { slam: 2 }, heartsAtKneel: 2, end: 'spared' });
		expect(river.hitsPerRoom['stepping-stones']).toEqual({ visits: 2, hits: 4, mean: 2, firstVisitHits: 1 });
		expect(river.hitsPerRoom['reed-shallows']).toEqual({ visits: 2, hits: 2, mean: 1, firstVisitHits: 2 });
		expect(river.hitsPerRoom['forest-edge']).toBeUndefined();
		expect(buildExport(family(), 'now').river).toEqual(river);
	});

	it('checks the M3a difficulty targets', () => {
		const t = Object.fromEntries(difficultyTargets(family()).map((x) => [x.id, x]));
		expect(t['river-runs-before-troll']).toMatchObject({ value: 2, met: true, detail: 'reached in run 3' });
		// First visits: willow-gate 0, reed-shallows 2, stepping-stones 1, bridge-foot 2, ruined-bridge 2, river-seal 0, old-ford 0 (k); heron-island 1, ruined-bridge 0 (k2).
		expect(t['river-hits-first-visit']).toMatchObject({ value: 0.89, met: true, detail: '9 first visits' });
		expect(t['troll-fight-length']).toMatchObject({ value: 31, met: true });
		expect(t['troll-fight-shape']).toMatchObject({ value: '3 slams, 1 stuck, 67% hearts', met: true });
		expect(t['troll-outcomes']).toMatchObject({ value: 'paid, passed, spared', met: true });
		expect(t['deflects-per-run']).toMatchObject({ value: 0.5, met: false, detail: '1 of 2 ended runs' });
		expect(t['river-changed-rooms-entered']).toMatchObject({ value: 0.5, met: false, detail: '1 of 2 ended runs with changed river rooms' });
		expect(t['toll-or-fight']).toMatchObject({ value: 0.5, met: true, detail: '1 paid, 1 fought' });
		// The stag's target no longer reads the troll's outcomes.
		expect(t['guardian-outcomes']).toMatchObject({ value: null, met: null });
	});

	it('flags a troll that kneels too fast, and a toll everyone pays', () => {
		const a = play('k');
		a.start(1);
		a.meetTroll();
		a.fight(8, 1, 0);
		a.resolve('slain');
		a.end(5);
		a.rec.touch();
		const fast = Object.fromEntries(difficultyTargets([a.rec.session]).map((x) => [x.id, x]));
		expect(fast['troll-fight-length']).toMatchObject({ value: 8, met: false });
		expect(fast['troll-fight-shape']).toMatchObject({ met: false });
		expect(fast['troll-outcomes']).toMatchObject({ value: 'slain', met: false });
		expect(fast['river-runs-before-troll']).toMatchObject({ value: 0, met: false });
		expect(fast['toll-or-fight']).toMatchObject({ value: 0, met: false });
	});

	it('counts a heir as having fought the troll only once a blow landed on it', () => {
		const sessions = (blows: number) => {
			const a = play('k');
			a.start(1);
			a.meetTroll();
			// On to the deck: it winds up, and the fight opens.
			a.bus.emit('enemy:telegraph', { id: TROLL, position: vec3(), durationMs: 1000 });
			for (let i = 0; i < blows; i++) a.bus.emit('combat:hit', { attackerId: 'player', targetId: TROLL, team: 'enemy', amount: 1, position: vec3() });
			a.enter('village');
			a.end(5, 'village');
			a.rec.touch();
			const b = play('k2');
			b.start(1);
			b.meetTroll();
			b.bus.emit('guardian:toll', { guardianId: 'troll', roomId: 'ruined-bridge', coins: 30, generation: 1 });
			b.resolve('paid');
			b.end(5);
			b.rec.touch();
			return [a.rec.session, b.rec.session];
		};
		const target = (blows: number) => difficultyTargets(sessions(blows)).find((t) => t.id === 'toll-or-fight')!;
		// Stepped on and off without a blow: the fight is on record, but only the payer made a choice.
		expect(riverSummary(sessions(0)).troll[0]!.fights).toMatchObject([{ blows: 0, end: 'fled' }]);
		expect(target(0)).toMatchObject({ value: 1, met: false, detail: '1 paid, 0 fought' });
		expect(target(1)).toMatchObject({ value: 0.5, met: true, detail: '1 paid, 1 fought' });
	});

	it('joins a reloaded heir\'s troll meeting: fled before the reload, paid after it', () => {
		const a = play('k');
		a.start(2);
		a.enter('reed-shallows');
		a.meetTroll();
		a.bus.emit('combat:hit', { attackerId: 'player', targetId: TROLL, team: 'enemy', amount: 1, position: vec3() });
		const talk = (p: ReturnType<typeof play>, npcId: string, asked: boolean) => {
			if (asked) p.bus.emit('player:interact', { position: vec3(), targetId: `ruined-bridge:npc:${npcId}` });
			p.bus.emit('npc:talked', { npcId, roomId: 'ruined-bridge' });
			p.rec.step(vec3());
		};
		// Before the reload: two talks and a line the troll spoke unasked.
		talk(a, 'troll', true);
		talk(a, 'fisher', true);
		talk(a, 'troll', false);
		a.bus.emit('bark:show', { id: 'b', text: 't', speaker: null, position: null, durationMs: 1, channel: 'bark' });
		a.bus.emit('storylet:fired', { storyletId: 's', channel: 'bark', roomId: null });
		a.rec.abandon();
		const b = play('k');
		b.start(2);
		b.meetTroll();
		talk(b, 'troll', true);
		talk(b, 'troll', false);
		b.bus.emit('bark:show', { id: 'b', text: 't', speaker: null, position: null, durationMs: 1, channel: 'bark' });
		b.bus.emit('guardian:toll', { guardianId: 'troll', roomId: 'ruined-bridge', coins: 30, generation: 2 });
		b.resolve('paid');
		b.end(5);
		b.rec.touch();
		const [heir] = heirRuns([a.rec.session, b.rec.session]);
		expect(heir!.guardian).toMatchObject({ attempts: 2, results: { troll: 'paid' }, tolls: [{ coins: 30 }] });
		expect(heir!.guardian.fights).toHaveLength(1);
		expect(heir!.river).toMatchObject({ route: ['south-bank'], perchedRooms: 1 });
		// Talks from both sides of the reload.
		expect(heir!.story).toEqual({ barks: { bark: 2 }, npcTalks: 3, talksByNpc: { troll: 2, fisher: 1 }, npcReplies: 2, storylets: 1 });
		expect(riverSummary([a.rec.session, b.rec.session]).troll).toHaveLength(1);
	});
});

describe('the quality step in the export (#460)', () => {
	it('carries each session quality record, and still reports a session recorded before it', () => {
		const old = twoRunSession({ dashSmash: false, look: false, play: false });
		delete old.quality;
		const live = twoRunSession({ dashSmash: false, look: false, play: false });
		live.quality = { devicePixelRatio: 3, level: 3, pixelRatio: 1, shadows: false, changes: [{ msIntoSession: 9000, sessionRun: 1, level: 3, pixelRatio: 1, shadows: false, frameMs: 34 }] };
		const out = buildExport([old, live], '2026-12-03T00:00:00.000Z');
		expect(out.sessions[0]!.quality).toBeUndefined();
		expect(out.sessions[0]!.runCount).toBe(2);
		expect(out.sessions[1]!.quality).toEqual(live.quality);
	});
});

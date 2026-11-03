import { ROOMS } from '../world/rooms';
import { TELEMETRY_VERSION, type GateSummary, type RunRecord, type SessionRecord, type SessionReport, type TargetCheck, type TelemetryExport } from './schema';

/** Derive the gate signals for one session. */
export function gateSummary(session: SessionRecord): GateSummary {
	const runs = session.runs;
	let firstDashSmash: GateSummary['firstDashSmash'] = null;
	for (const run of runs) {
		const entry = run.timeline.find((e) => e.type === 'dash-smash');
		if (entry) {
			const before = runs.filter((r) => r.sessionRun < run.sessionRun).reduce((sum, r) => sum + r.activeMs, 0);
			firstDashSmash = { sessionRun: run.sessionRun, msIntoRun: entry.ms, msIntoSession: before + entry.ms };
			break;
		}
	}

	// A heir with changed rooms is generation 2+, whether or not this page load saw the generation before (a reload).
	const withChanges = runs.filter((r) => r.changedRooms.length > 0);
	let firstChangedRoomVisit: GateSummary['firstChangedRoomVisit'] = null;
	for (const run of withChanges) {
		const first = run.changedRoomsEntered[0];
		if (first) {
			firstChangedRoomVisit = { sessionRun: run.sessionRun, roomId: first.roomId, msIntoRun: first.msIntoRun, sawTell: first.sawTell };
			break;
		}
	}
	const entered = withChanges.flatMap((r) => r.changedRoomsEntered);

	const run1 = runs.find((r) => r.sessionRun === 1);
	const last = runs[runs.length - 1];
	const second = runs.find((r) => r.sessionRun === 2);
	const secondRunRoomsEntered = Math.max(0, (second?.rooms.length ?? 0) - 1);
	const decisions = runs.reduce((sum, r) => sum + r.decisions.banked + r.decisions.pushedOn, 0);
	const routePicks = runs.reduce((sum, r) => sum + (r.decisions.routePicks ?? 0), 0);
	const fightsSkipped = runs.reduce((sum, r) => sum + (r.decisions.fightsSkipped ?? 0), 0);
	const perRun = (n: number) => (runs.length ? Math.round((n / runs.length) * 100) / 100 : 0);
	return {
		dashSmashed: runs.some((r) => r.counts.dashSmashes > 0),
		firstDashSmash,
		continuePressed: run1?.continued === true,
		deathToContinueMs: run1?.deathToContinueMs ?? null,
		endedWithoutContinue: last?.continued === false,
		secondRunStarted: second !== undefined,
		secondRunEngaged: second?.firstInputMs != null && secondRunRoomsEntered > 0,
		secondRunRoomsEntered,
		deathToSecondRunInputMs: second?.sincePreviousDeathToInputMs ?? null,
		wentToLook: firstChangedRoomVisit !== null,
		foundPrize: withChanges.some((r) => r.prizesInChangedRooms > 0),
		firstChangedRoomVisit,
		runsWithChanges: withChanges.length,
		runsThatLooked: withChanges.filter((r) => r.changedRoomsEntered.length > 0).length,
		changedRoomsOffered: withChanges.reduce((sum, r) => sum + r.changedRooms.length, 0),
		changedRoomsEntered: entered.length,
		changedRoomsEnteredAfterTell: entered.filter((e) => e.sawTell).length,
		prizesOpenedInChangedRooms: withChanges.reduce((sum, r) => sum + r.prizesInChangedRooms, 0),
		runsThatOpenedAPrize: withChanges.filter((r) => r.prizesInChangedRooms > 0).length,
		decisionsPerRun: perRun(decisions),
		routePicksPerRun: perRun(routePicks),
		fightsSkippedPerRun: perRun(fightsSkipped),
		choicesPerRun: perRun(decisions + routePicks + fightsSkipped),
	};
}

export function sessionReport(session: SessionRecord): SessionReport {
	return {
		...session,
		runCount: session.runs.length,
		totalRunMs: session.runs.reduce((sum, r) => sum + r.activeMs, 0),
		gate: gateSummary(session),
	};
}

const MINUTE = 60_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

function median(values: number[]): number | null {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * One record per heir: a reload closes the open run as abandoned (`quit`) and
 * the next page load starts the same heir again, so an abandoned run joins the
 * next run of the same kingdom and generation. Without this a reload counts one
 * heir twice: two short runs, and a look before the reload lost from the second.
 */
export function heirRuns(sessions: SessionRecord[]): RunRecord[] {
	const out: { key: string; run: RunRecord }[] = [];
	for (const session of sessions) {
		for (const run of session.runs) {
			const key = `${session.kingdomId}:${run.generation}`;
			const prev = out[out.length - 1];
			if (prev && prev.key === key && prev.run.abandoned) prev.run = mergeRuns(prev.run, run);
			else out.push({ key, run });
		}
	}
	return out.map((h) => h.run);
}

function mergeRuns(a: RunRecord, b: RunRecord): RunRecord {
	const entered = [...a.changedRoomsEntered];
	for (const e of b.changedRoomsEntered) if (!entered.some((x) => x.roomId === e.roomId)) entered.push(e);
	return {
		...b,
		activeMs: a.activeMs + b.activeMs,
		pausedMs: a.pausedMs + b.pausedMs,
		death: b.death ?? a.death,
		loot: { ...b.loot, picked: a.loot.picked + b.loot.picked, banked: a.loot.banked + b.loot.banked, bankVisits: a.loot.bankVisits + b.loot.bankVisits, lostToRelic: a.loot.lostToRelic + b.loot.lostToRelic },
		rooms: [...a.rooms, ...b.rooms],
		changedRooms: [...new Set([...a.changedRooms, ...b.changedRooms])],
		changedRoomsEntered: entered,
		tellsSeen: [...a.tellsSeen, ...b.tellsSeen],
		prizeChests: [...a.prizeChests, ...b.prizeChests],
		prizesInChangedRooms: a.prizesInChangedRooms + b.prizesInChangedRooms,
		guardian: { ...b.guardian, attempts: a.guardian.attempts + b.guardian.attempts, outcomes: [...a.guardian.outcomes, ...b.guardian.outcomes] },
	};
}

const within = (value: number | null, min: number, max: number): boolean | null => (value === null ? null : value >= min && value <= max);

/**
 * The brief's difficulty targets (14-m2-brief.md), checked against every run
 * in the export, oldest first. One browser is usually one tester; pool several
 * testers' exports to judge the cross-tester targets.
 */
export function difficultyTargets(sessions: SessionRecord[]): TargetCheck[] {
	const runs = heirRuns(sessions);
	const ended = runs.filter((r) => r.cause !== null);

	const lengths = ended.map((r) => r.activeMs / MINUTE);
	const medianMin = median(lengths);
	const first = runs[0];
	const firstMin = first && first.cause !== null ? first.activeMs / MINUTE : null;

	// Deaths before the first guardian encounter, in play order.
	const reached = runs.findIndex((r) => r.guardian.attempts > 0);
	const deathsBefore = reached < 0 ? null : runs.slice(0, reached).filter((r) => r.death).length;

	const banked = ended.filter((r) => r.loot.banked > 0).length;
	const bankRate = ended.length ? banked / ended.length : null;

	const lost = runs.reduce((sum, r) => sum + r.loot.lostToRelic, 0);
	const bankedCoins = runs.reduce((sum, r) => sum + r.loot.banked, 0);
	const relicRatio = bankedCoins > 0 ? lost / bankedCoins : lost > 0 ? Infinity : null;

	// First visit by this kingdom to each forest room, across every session in the export.
	const seen = new Set<string>();
	const firstVisitHits: number[] = [];
	for (const s of sessions) {
		for (const r of s.runs) {
			for (const v of r.rooms) {
				const key = `${s.kingdomId}:${v.roomId}`;
				if (seen.has(key)) continue;
				seen.add(key);
				if (ROOMS[v.roomId]?.area === 'forest' && v.durationMs !== null) firstVisitHits.push(v.hitsTaken);
			}
		}
	}
	const hitsMean = firstVisitHits.length ? firstVisitHits.reduce((a, b) => a + b, 0) / firstVisitHits.length : null;

	const withChanges = ended.filter((r) => r.changedRooms.length > 0);
	const looked = withChanges.filter((r) => r.changedRoomsEntered.length > 0).length;

	const outcomes = new Set(runs.flatMap((r) => r.guardian.outcomes.map((o) => o.outcome)));
	const bothOutcomes = outcomes.size ? outcomes.has('spared') && outcomes.has('slain') : null;

	return [
		{ id: 'run-length', measure: 'Median run length (min)', target: '10-15', value: medianMin === null ? null : round2(medianMin), met: within(medianMin, 10, 15), detail: `${ended.length} ended runs (a reload's halves joined)` },
		{ id: 'first-run-length', measure: 'First run length (min)', target: 'at least 4', value: firstMin === null ? null : round2(firstMin), met: firstMin === null ? null : firstMin >= 4, detail: first ? `run ${first.runId}` : 'no runs' },
		{
			id: 'deaths-before-guardian',
			measure: 'Deaths before the guardian is first reached',
			target: '2-4',
			value: deathsBefore,
			met: within(deathsBefore, 2, 4),
			detail: reached < 0 ? 'guardian not reached' : `reached in run ${reached + 1}`,
		},
		{ id: 'bank-rate', measure: 'Runs that bank at least once', target: '40-70%', value: bankRate === null ? null : round2(bankRate), met: within(bankRate, 0.4, 0.7), detail: `${banked} of ${ended.length} ended runs` },
		{
			id: 'relic-to-bank',
			measure: 'Coins lost to relics per coin banked',
			target: '1:3 to 1:1 (0.33-1)',
			value: relicRatio === null ? null : Number.isFinite(relicRatio) ? round2(relicRatio) : 'none banked',
			met: relicRatio === null ? null : within(relicRatio, 1 / 3, 1),
			detail: `${lost} lost, ${bankedCoins} banked`,
		},
		{
			id: 'forest-hits-first-visit',
			measure: 'Hits taken per forest room, first visit',
			target: '0.5-1.5',
			value: hitsMean === null ? null : round2(hitsMean),
			met: within(hitsMean, 0.5, 1.5),
			detail: `${firstVisitHits.length} first visits`,
		},
		{
			id: 'changed-rooms-entered',
			measure: 'Next heirs who entered at least one changed room',
			target: 'every heir with changes',
			value: withChanges.length ? round2(looked / withChanges.length) : null,
			met: withChanges.length ? looked === withChanges.length : null,
			detail: `${looked} of ${withChanges.length} ended runs with changed rooms`,
		},
		{
			id: 'guardian-outcomes',
			measure: 'Guardian outcomes seen',
			target: 'both spared and slain (across testers)',
			value: outcomes.size ? [...outcomes].sort().join(', ') : null,
			met: bothOutcomes,
			detail: 'pool exports from several testers for this one',
		},
	];
}

export function buildExport(sessions: SessionRecord[], exportedAt: string): TelemetryExport {
	return { schema: 'ana-telemetry', version: TELEMETRY_VERSION, exportedAt, sessions: sessions.map(sessionReport), targets: difficultyTargets(sessions) };
}

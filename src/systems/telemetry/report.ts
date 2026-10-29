import { TELEMETRY_VERSION, type GateSummary, type SessionRecord, type SessionReport, type TelemetryExport } from './schema';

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

	let firstChangedRoomVisit: GateSummary['firstChangedRoomVisit'] = null;
	for (const run of runs) {
		const first = run.changedRoomsEntered[0];
		if (run.sessionRun > 1 && first) {
			firstChangedRoomVisit = { sessionRun: run.sessionRun, roomId: first.roomId, msIntoRun: first.msIntoRun };
			break;
		}
	}

	const run1 = runs.find((r) => r.sessionRun === 1);
	const last = runs[runs.length - 1];
	const second = runs.find((r) => r.sessionRun === 2);
	const secondRunRoomsEntered = Math.max(0, (second?.rooms.length ?? 0) - 1);
	const decisions = runs.reduce((sum, r) => sum + r.decisions.banked + r.decisions.pushedOn, 0);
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
		firstChangedRoomVisit,
		decisionsPerRun: runs.length ? Math.round((decisions / runs.length) * 100) / 100 : 0,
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

export function buildExport(sessions: SessionRecord[], exportedAt: string): TelemetryExport {
	return { schema: 'ana-telemetry', version: TELEMETRY_VERSION, exportedAt, sessions: sessions.map(sessionReport) };
}

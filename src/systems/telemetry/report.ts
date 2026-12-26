import { RIVER_SETS, ROOMS } from '../world/rooms';
import { guardianResults } from './recorder';
import { TELEMETRY_VERSION, type GateSummary, type GuardianResult, type RiverRoute, type RiverSummary, type RunRecord, type SessionRecord, type SessionReport, type TargetCheck, type TelemetryExport, type TrollMeeting } from './schema';

/** The bridge troll's guardian id (its spawn id in ruined-bridge). */
export const TROLL_ID = 'troll';
const FORD_ROOM = 'old-ford';

/** Which way across the river a room is on. willow-gate (the fork) and the rooms past where the banks meet are on none. */
export function riverRoute(roomId: string): RiverRoute | null {
	if (roomId === FORD_ROOM) return 'ford';
	if (roomId !== 'willow-gate' && (RIVER_SETS.a as readonly string[]).includes(roomId)) return 'south-bank';
	if ((RIVER_SETS.b as readonly string[]).includes(roomId)) return 'islands';
	return null;
}

const isRiver = (roomId: string): boolean => ROOMS[roomId]?.area === 'river';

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

function sumByKey(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
	const out = { ...a };
	for (const [key, n] of Object.entries(b)) out[key] = (out[key] ?? 0) + n;
	return out;
}

function mergeRuns(a: RunRecord, b: RunRecord): RunRecord {
	const entered = [...a.changedRoomsEntered];
	for (const e of b.changedRoomsEntered) if (!entered.some((x) => x.roomId === e.roomId)) entered.push(e);
	const turn = b.river.turn ?? a.river.turn;
	const merged: RunRecord = {
		...b,
		danger: a.danger && b.danger ? { start: a.danger.start, end: b.danger.end } : (b.danger ?? a.danger),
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
		counts: { ...b.counts, itemsGranted: [...a.counts.itemsGranted, ...b.counts.itemsGranted] },
		story: {
			barks: sumByKey(a.story.barks, b.story.barks),
			npcTalks: a.story.npcTalks + b.story.npcTalks,
			talksByNpc: sumByKey(a.story.talksByNpc, b.story.talksByNpc),
			npcReplies: a.story.npcReplies + b.story.npcReplies,
			storylets: a.story.storylets + b.story.storylets,
		},
		guardian: {
			...b.guardian,
			attempts: a.guardian.attempts + b.guardian.attempts,
			encounters: [...a.guardian.encounters, ...b.guardian.encounters],
			outcomes: [...a.guardian.outcomes, ...b.guardian.outcomes],
			fights: [...a.guardian.fights, ...b.guardian.fights],
			tolls: [...a.guardian.tolls, ...b.guardian.tolls],
			tollsRefused: [...a.guardian.tollsRefused, ...b.guardian.tollsRefused],
		},
		river: {
			route: [...new Set([...a.river.route, ...b.river.route])],
			turn: turn ? { ...turn, roomsEntered: [...new Set([...(a.river.turn?.roomsEntered ?? []), ...(b.river.turn?.roomsEntered ?? [])])] } : null,
			waystonesLit: [...new Set([...a.river.waystonesLit, ...b.river.waystonesLit])],
			waystoneUses: [...a.river.waystoneUses, ...b.river.waystoneUses],
			deflects: { swatted: a.river.deflects.swatted + b.river.deflects.swatted, returned: a.river.deflects.returned + b.river.deflects.returned, landed: a.river.deflects.landed + b.river.deflects.landed },
			perchedRooms: new Set([...a.rooms, ...b.rooms].filter((v) => perchedCasters(v.roomId, v.stateId) > 0).map((v) => v.roomId)).size,
			firstPerchedMs: a.river.firstPerchedMs ?? b.river.firstPerchedMs,
		},
	};
	// The reload's first half ended with the tab, so it carries no results: read them off the joined record.
	if (b.endedAt && !b.abandoned) merged.guardian.results = guardianResults(merged);
	return merged;
}

/** Perched casters a room's state posts (the river's crossfires). */
export function perchedCasters(roomId: string, stateId: string): number {
	return (ROOMS[roomId]?.states[stateId]?.spawns ?? []).filter((spawn) => spawn.kind === 'caster' && spawn.perch).length;
}

/** The M3a counters (15-m3-brief.md, Telemetry) over every heir in the export. */
export function riverSummary(sessions: SessionRecord[]): RiverSummary {
	const runs = heirRuns(sessions);
	const river = runs.filter((r) => r.rooms.some((v) => isRiver(v.roomId)));

	const troll: TrollMeeting[] = [];
	const trollResults: Partial<Record<GuardianResult, number>> = {};
	for (const run of runs) {
		const met = run.guardian.encounters.find((e) => e.guardianId === TROLL_ID);
		if (!met) continue;
		const result = run.guardian.results[TROLL_ID] ?? null;
		if (result) trollResults[result] = (trollResults[result] ?? 0) + 1;
		troll.push({
			generation: run.generation,
			heir: run.heir,
			disposition: met.disposition,
			result,
			pouchAtPost: met.pouch,
			tollPaid: run.guardian.tolls.filter((t) => t.guardianId === TROLL_ID).reduce((sum, t) => sum + t.coins, 0),
			fights: run.guardian.fights.filter((f) => f.guardianId === TROLL_ID),
		});
	}

	const tolls = runs.flatMap((r) => r.guardian.tolls);
	const sum = (pick: (r: RunRecord) => number) => runs.reduce((total, r) => total + pick(r), 0);
	const routes: Record<RiverRoute, number> = { 'south-bank': 0, islands: 0, ford: 0 };
	for (const run of runs) for (const route of run.river.route) routes[route]++;

	const turned = runs.filter((r) => r.river.turn);
	const byKind: Record<string, number> = {};
	for (const run of turned) byKind[run.river.turn!.kind] = (byKind[run.river.turn!.kind] ?? 0) + 1;

	const withChanges = runs.map((r) => ({ offered: r.changedRooms.filter(isRiver), entered: r.changedRoomsEntered.filter((e) => isRiver(e.roomId)) })).filter((r) => r.offered.length > 0);
	const entered = withChanges.flatMap((r) => r.entered);

	const hitsPerRoom: RiverSummary['hitsPerRoom'] = {};
	for (const run of runs) {
		for (const visit of run.rooms) {
			if (!isRiver(visit.roomId) || visit.durationMs === null) continue;
			const room = (hitsPerRoom[visit.roomId] ??= { visits: 0, hits: 0, mean: 0, firstVisitHits: null });
			room.visits++;
			room.hits += visit.hitsTaken;
			room.mean = round2(room.hits / room.visits);
		}
	}
	for (const first of firstVisits(sessions, 'river')) if (hitsPerRoom[first.roomId] && hitsPerRoom[first.roomId]!.firstVisitHits === null) hitsPerRoom[first.roomId]!.firstVisitHits = first.hitsTaken;

	return {
		riverRuns: river.length,
		troll,
		trollResults,
		toll: { paid: tolls.length, coins: tolls.reduce((total, t) => total + t.coins, 0), refused: sum((r) => r.guardian.tollsRefused.length) },
		deflects: {
			swatted: sum((r) => r.river.deflects.swatted),
			returned: sum((r) => r.river.deflects.returned),
			landed: sum((r) => r.river.deflects.landed),
			runsWithPerched: runs.filter((r) => r.river.perchedRooms > 0).length,
			runsThatDeflected: runs.filter((r) => r.river.perchedRooms > 0 && r.river.deflects.returned > 0).length,
		},
		routes,
		turns: { offered: turned.length, seen: turned.filter((r) => r.river.turn!.roomsEntered.length > 0).length, byKind },
		waystones: { lit: sum((r) => r.river.waystonesLit.length), uses: sum((r) => r.river.waystoneUses.length), runsThatTravelled: runs.filter((r) => r.river.waystoneUses.length > 0).length },
		itemsByGeneration: runs.filter((r) => r.counts.itemsGranted.length > 0).map((r) => ({ generation: r.generation, heir: r.heir, items: [...r.counts.itemsGranted] })),
		changedRooms: {
			runsWithChanges: withChanges.length,
			runsThatLooked: withChanges.filter((r) => r.entered.length > 0).length,
			offered: withChanges.reduce((total, r) => total + r.offered.length, 0),
			entered: entered.length,
			enteredAfterTell: entered.filter((e) => e.sawTell).length,
		},
		hitsPerRoom,
	};
}

/** This kingdom's first finished visit to each room of `area`, across every session, oldest first. */
function firstVisits(sessions: SessionRecord[], area: string): { roomId: string; hitsTaken: number }[] {
	const seen = new Set<string>();
	const out: { roomId: string; hitsTaken: number }[] = [];
	for (const s of sessions) {
		for (const r of s.runs) {
			for (const v of r.rooms) {
				const key = `${s.kingdomId}:${v.roomId}`;
				if (seen.has(key)) continue;
				seen.add(key);
				if (ROOMS[v.roomId]?.area === area && v.durationMs !== null) out.push({ roomId: v.roomId, hitsTaken: v.hitsTaken });
			}
		}
	}
	return out;
}

const mean = (values: number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

const within = (value: number | null, min: number, max: number): boolean | null => (value === null ? null : value >= min && value <= max);

/**
 * The briefs' difficulty targets (14-m2-brief.md, then 15-m3-brief.md), checked against every run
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

	const firstVisitHits = firstVisits(sessions, 'forest').map((v) => v.hitsTaken);
	const hitsMean = mean(firstVisitHits);

	const withChanges = ended.filter((r) => r.changedRooms.length > 0);
	const looked = withChanges.filter((r) => r.changedRoomsEntered.length > 0).length;

	// The forest's guardian only: the troll has its own target below.
	const outcomes = new Set(runs.flatMap((r) => r.guardian.outcomes.filter((o) => o.guardianId !== TROLL_ID).map((o) => o.outcome)));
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
		...riverTargets(sessions, runs),
	];
}

/** 15-m3-brief.md, Difficulty targets for M3a. Run length is the same 10-15 minutes as M2's, checked above. */
function riverTargets(sessions: SessionRecord[], runs: RunRecord[]): TargetCheck[] {
	const ended = runs.filter((r) => r.cause !== null);
	const inRiver = (r: RunRecord) => r.rooms.some((v) => isRiver(v.roomId));
	const metTroll = (r: RunRecord) => r.guardian.encounters.some((e) => e.guardianId === TROLL_ID);

	const reached = runs.findIndex(metTroll);
	const runsBefore = reached < 0 ? null : runs.slice(0, reached).filter(inRiver).length;

	const riverHits = firstVisits(sessions, 'river').map((v) => v.hitsTaken);
	const riverHitsMean = mean(riverHits);

	// Fights that reached the kneel: one the heir fled or died in has no length to compare.
	const knelt = runs.flatMap((r) => r.guardian.fights.filter((f) => f.guardianId === TROLL_ID && f.kneelMs !== null));
	const kneelS = median(knelt.map((f) => f.kneelMs! / 1000));
	const slams = median(knelt.map((f) => f.moves.slam));
	const stuck = median(knelt.map((f) => f.moves.stuck));
	const hearts = median(knelt.map((f) => (f.maxHearts > 0 ? (f.heartsAtKneel ?? 0) / f.maxHearts : 0)));

	const results = runs.map((r) => r.guardian.results[TROLL_ID]).filter((r): r is GuardianResult => r !== undefined);
	const chosen = (['spared', 'slain', 'paid'] as const).filter((r) => results.includes(r));

	const withPerched = ended.filter((r) => r.river.perchedRooms > 0);
	const deflected = withPerched.filter((r) => r.river.deflects.returned > 0).length;

	const withChanges = ended.filter((r) => r.changedRooms.some(isRiver));
	const looked = withChanges.filter((r) => r.changedRoomsEntered.some((e) => isRiver(e.roomId))).length;

	// Each heir who met a troll asking its toll either paid or fought; one who did neither chose nothing yet.
	// A fight the heir never landed a blow in (a step on to the deck, then off) is not a choice to fight.
	const paid = runs.filter((r) => r.guardian.tolls.some((t) => t.guardianId === TROLL_ID)).length;
	const fought = runs.filter((r) => r.guardian.fights.some((f) => f.guardianId === TROLL_ID && f.blows > 0) && !r.guardian.tolls.some((t) => t.guardianId === TROLL_ID)).length;
	const payShare = paid + fought > 0 ? paid / (paid + fought) : null;

	return [
		{
			id: 'river-runs-before-troll',
			measure: 'River runs before the troll is first reached',
			target: '2-4',
			value: runsBefore,
			met: within(runsBefore, 2, 4),
			detail: reached < 0 ? 'troll not reached' : `reached in run ${reached + 1}`,
		},
		{
			id: 'river-hits-first-visit',
			measure: 'Hits taken per river room, first visit',
			target: '0.8-2',
			value: riverHitsMean === null ? null : round2(riverHitsMean),
			met: within(riverHitsMean, 0.8, 2),
			detail: `${riverHits.length} first visits`,
		},
		{
			id: 'troll-fight-length',
			measure: 'Troll fight, first blow or wind-up to the kneel (s, median)',
			target: '25-45',
			value: kneelS === null ? null : round2(kneelS),
			met: within(kneelS, 25, 45),
			detail: `${knelt.length} fights that reached the kneel; the brief sets this for a heir who never dodges, at 100% damage`,
		},
		{
			id: 'troll-fight-shape',
			measure: 'Troll fight before the kneel (medians)',
			target: '2+ slams, 1+ stuck club, half the hearts left',
			value: slams === null || stuck === null || hearts === null ? null : `${slams} slams, ${stuck} stuck, ${Math.round(hearts * 100)}% hearts`,
			met: slams === null || stuck === null || hearts === null ? null : slams >= 2 && stuck >= 1 && hearts >= 0.5,
			detail: `${knelt.length} fights that reached the kneel`,
		},
		{
			id: 'troll-outcomes',
			measure: 'Troll outcomes seen',
			target: 'at least two of spared, slain, paid (across testers)',
			value: results.length ? [...new Set(results)].sort().join(', ') : null,
			met: results.length ? chosen.length >= 2 : null,
			detail: `${results.length} heirs met the troll; pool exports from several testers for this one`,
		},
		{
			id: 'deflects-per-run',
			measure: 'Runs with a bolt sent back, of runs that met a perched caster',
			target: 'every such run',
			value: withPerched.length ? round2(deflected / withPerched.length) : null,
			met: withPerched.length ? deflected === withPerched.length : null,
			detail: `${deflected} of ${withPerched.length} ended runs`,
		},
		{
			id: 'river-changed-rooms-entered',
			measure: 'Next heirs who entered at least one changed river room',
			target: 'every heir with river changes',
			value: withChanges.length ? round2(looked / withChanges.length) : null,
			met: withChanges.length ? looked === withChanges.length : null,
			detail: `${looked} of ${withChanges.length} ended runs with changed river rooms`,
		},
		{
			id: 'toll-or-fight',
			measure: 'Heirs who paid the toll, of those who paid or fought',
			target: '20-80% (neither above 80%)',
			value: payShare === null ? null : round2(payShare),
			met: within(payShare, 0.2, 0.8),
			detail: `${paid} paid, ${fought} fought`,
		},
	];
}

export function buildExport(sessions: SessionRecord[], exportedAt: string): TelemetryExport {
	return { schema: 'ana-telemetry', version: TELEMETRY_VERSION, exportedAt, sessions: sessions.map(sessionReport), river: riverSummary(sessions), targets: difficultyTargets(sessions) };
}

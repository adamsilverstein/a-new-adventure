import type { RoomId, RoomStateId, Vec3 } from '@core/types';

/**
 * The exported JSON. Field-by-field reference and how to read it for the M1
 * gate: docs/playtest/telemetry.md. Bump TELEMETRY_VERSION on breaking changes.
 */
export const TELEMETRY_VERSION = 3;

export interface TelemetryExport {
	schema: 'ana-telemetry';
	version: typeof TELEMETRY_VERSION;
	exportedAt: string;
	/** Oldest first. The last one is the live session. */
	sessions: SessionReport[];
	/** The M3a counters (15-m3-brief.md, Telemetry), summed over every heir in this export. */
	river: RiverSummary;
	/** The briefs' difficulty targets, checked against every run in this export. */
	targets: TargetCheck[];
}

export type TargetId =
	// 14-m2-brief.md
	| 'run-length'
	| 'first-run-length'
	| 'deaths-before-guardian'
	| 'bank-rate'
	| 'relic-to-bank'
	| 'forest-hits-first-visit'
	| 'changed-rooms-entered'
	| 'guardian-outcomes'
	// 15-m3-brief.md
	| 'river-runs-before-troll'
	| 'river-hits-first-visit'
	| 'troll-fight-length'
	| 'troll-fight-shape'
	| 'troll-outcomes'
	| 'deflects-per-run'
	| 'river-changed-rooms-entered'
	| 'toll-or-fight';

/** One difficulty target from 14-m2-brief.md or 15-m3-brief.md. `met` is null when the export has no data for it yet. */
export interface TargetCheck {
	id: TargetId;
	measure: string;
	target: string;
	value: number | string | null;
	met: boolean | null;
	/** How the value was counted, e.g. "3 of 4 runs". */
	detail: string;
}

/** One page load. */
export interface SessionRecord {
	sessionId: string;
	startedAt: string;
	/** Wall clock of the last recorded activity; a closed tab's session ends here. */
	lastActiveAt: string;
	kingdomId: string;
	seed: number;
	/** Active ms (paused and hidden time excluded) from page load to the last activity. */
	activeMs: number;
	pausedMs: number;
	runs: RunRecord[];
	/** The renderer's quality step (#460) over the session. Absent in sessions recorded before it. */
	quality?: SessionQuality;
	/**
	 * Each time the music's code failed to load (#485), oldest first. Empty when it loaded or never needed to.
	 * One with `final: true` means the rest of the session had no music. Absent in sessions recorded before it.
	 */
	musicFailures?: MusicFailure[];
}

export interface MusicFailure {
	/** Active ms into the session. */
	msIntoSession: number;
	/** Which load this was, 1-based; audio/ tries up to 3. */
	attempt: number;
	/** No tries left: no music for the rest of the session. */
	final: boolean;
	/** The error's message, as the browser gave it. */
	message: string;
}

/** Where the quality step (core/quality.ts) left this session, and each step it took. */
export interface SessionQuality {
	/** The screen's `devicePixelRatio`: level 0 draws at this, capped at 2. */
	devicePixelRatio: number;
	/** The level the session is at now, or ended on: 0 is full, 3 is pixel ratio 1 with no shadows. */
	level: number;
	pixelRatio: number;
	shadows: boolean;
	/** Every change, oldest first. Empty when the session stayed at full quality. */
	changes: QualityChange[];
}

export interface QualityChange {
	/** Active ms into the session. */
	msIntoSession: number;
	/** The run going on then (1-based within the session), or null between runs. */
	sessionRun: number | null;
	level: number;
	pixelRatio: number;
	shadows: boolean;
	/** The 75th percentile frame time in ms that moved it; null for a level pinned with `?quality=` or set by hand. */
	frameMs: number | null;
}

export interface SessionReport extends SessionRecord {
	runCount: number;
	/** Sum of run activeMs. */
	totalRunMs: number;
	gate: GateSummary;
}

/** The M1 gate signals, derived from the runs at export time. */
export interface GateSummary {
	/** Any smash landed during (or just after) a dash. */
	dashSmashed: boolean;
	firstDashSmash: { sessionRun: number; msIntoRun: number; msIntoSession: number } | null;
	/** Gate B1: after run 1's death the player pressed "Continue as <heir>". */
	continuePressed: boolean;
	/** Run 1 death to that press. */
	deathToContinueMs: number | null;
	/** The session's last run ended in a death and the player never pressed Continue (they left at the prompt). */
	endedWithoutContinue: boolean;
	/** A run after the first one started. */
	secondRunStarted: boolean;
	/** Gate B1: the run 2 heir was played (any input) into at least one room past the start room. */
	secondRunEngaged: boolean;
	/** Rooms run 2 entered after its start room: "played into at least one room" (gate B1). */
	secondRunRoomsEntered: number;
	/** Run 1 death to the first input of run 2. */
	deathToSecondRunInputMs: number | null;
	/** Some later heir entered a room that changed for their generation. */
	wentToLook: boolean;
	/** Going to look paid: some heir opened the prize chest (#116) in a room changed for their generation. */
	foundPrize: boolean;
	firstChangedRoomVisit: { sessionRun: number; roomId: RoomId; msIntoRun: number; sawTell: boolean } | null;
	/** Runs with changed rooms (generation 2+), and how many of them entered at least one (brief target: all). */
	runsWithChanges: number;
	runsThatLooked: number;
	/** Of every changed room offered to a heir, how many they entered, and how many after seeing its tell. */
	changedRoomsOffered: number;
	changedRoomsEntered: number;
	changedRoomsEnteredAfterTell: number;
	/** Prize chests (#116) opened in rooms changed for that heir's generation, summed over those heirs: a deliberate detour. */
	prizesOpenedInChangedRooms: number;
	/** Heirs with changed rooms who opened at least one of those rooms' prize chests. */
	runsThatOpenedAPrize: number;
	/** Mean of banks + push-ons per run (O9 proxy). Kept as it was for comparison with older exports. */
	decisionsPerRun: number;
	/** Mean route picks per run: exits taken from a fork room (#16). */
	routePicksPerRun: number;
	/** Mean fights skipped per run: rooms left with enemies still alive (#16). */
	fightsSkippedPerRun: number;
	/** Mean of banks + push-ons + route picks + fights skipped per run: every choice telemetry sees (#16). */
	choicesPerRun: number;
}

export interface RunRecord {
	runId: string;
	/** 1-based index of this run within the session. 2+ means "run 2 started". */
	sessionRun: number;
	generation: number;
	heir: string;
	/** The kingdom's danger level (#569, 0 to 3) as the run started and as it ended. Null in runs recorded before it. */
	danger: { start: number; end: number } | null;
	startedAt: string;
	endedAt: string | null;
	/** Active ms from run:started to run:ended (or the last activity). */
	activeMs: number;
	pausedMs: number;
	/** Simulation ms reported by generation/ on run:ended (scaled by game speed). The heir's whole run, so it includes time before a reload. */
	gameMs: number | null;
	/** `quit` with `abandoned` when the tab closed mid-run. */
	cause: 'died' | 'banked' | 'quit' | null;
	abandoned: boolean;
	/** Active ms the generation card for this heir was up, generation:started to intro:finished (null: skipped or not reported). */
	introMs: number | null;
	/** Active ms after run:started until the first move, dash, attack or interact. Null: never played. */
	firstInputMs: number | null;
	/**
	 * After this run's death: whether the player pressed "Continue as <heir>" (`run:continue`), and
	 * active ms from the death to the press. Null for runs that didn't end in a death, or by staying home (#589),
	 * where they count from that choice.
	 */
	continued: boolean | null;
	deathToContinueMs: number | null;
	/** Active ms from the previous run's death to this run:started / to this run's first input. */
	sincePreviousDeathMs: number | null;
	sincePreviousDeathToInputMs: number | null;
	death: DeathRecord | null;
	/** Coming home for good (#589). Absent in runs recorded before it. */
	home?: HomeRecord;
	loot: LootRecord;
	counts: Counts;
	/** Rooms in entry order; a room entered twice appears twice. */
	rooms: RoomVisit[];
	/** Rooms generation/ changed for this generation (generation:started, or the save after a reload). */
	changedRooms: RoomId[];
	/**
	 * First entry into each changed room, in order. `sawTell`: the heir was near that room's tell-board arm, or
	 * near its door tell at least TELL_LEAD_MS before walking in (every walk to a door passes the icon).
	 */
	changedRoomsEntered: { roomId: RoomId; msIntoRun: number; sawTell: boolean }[];
	/** First time this run the heir came within TELL_LOOK_M of each tell (a door tell's icon, a tell-board arm) for a changed room. */
	tellsSeen: TellSeen[];
	/** Every prize chest (prop id `prize-...`, #116) opened, in order. */
	prizeChests: PrizeOpened[];
	/** Of those, the ones in a room changed for this generation: the heir detoured to see what changed. */
	prizesInChangedRooms: number;
	magic: MagicRecord;
	story: StoryRecord;
	guardian: GuardianRecord;
	river: RiverRecord;
	decisions: Decisions;
	/** Metres walked or dashed (teleports excluded). */
	distanceM: number;
	/** Bounded log of notable events. */
	timeline: TimelineEntry[];
}

export interface HomeRecord {
	/** When the fire was lit for this heir, or null if they never had a reason to stop. */
	offeredMs: number | null;
	/** Times they were asked at the door, and times they chose one more room. */
	asked: number;
	wentOn: number;
	/** Set when they stayed: when, the coins they brought home, and the shield's tier. */
	stayed: { msIntoRun: number; coins: number; tier: number } | null;
	/** Blows turned by the shield this heir was given. */
	blowsTurned: number;
}

export interface DeathRecord {
	roomId: RoomId;
	position: Vec3;
	msIntoRun: number;
	sourceId: string;
	/** Enemy kind behind sourceId when known (`rusher`, `caster`), else the raw id. */
	killer: string;
	coinsCarried: number;
}

export interface LootRecord {
	picked: number;
	banked: number;
	/** Number of loot:banked events. */
	bankVisits: number;
	/** Pouch when the run ended. */
	carriedAtEnd: number;
	/** Coins left in a relic on death. */
	lostToRelic: number;
	/** Coins knocked out of the pouch by hits (they can be picked back up). */
	spilled: number;
	relicsRecovered: { relicId: string; coins: number; fromGeneration: number; roomId: RoomId }[];
}

export interface Counts {
	smashes: number;
	/** Smashes during a dash, a dash strike, or within DASH_GRACE_MS after one. */
	dashSmashes: number;
	smashesByKind: Record<string, number>;
	kills: number;
	killsByKind: Record<string, number>;
	dashes: number;
	attacks: number;
	interacts: number;
	hitsTaken: number;
	heartsLost: number;
	chestsOpened: number;
	wallsBroken: number;
	inheritedChestOpened: boolean;
	itemsGranted: string[];
	notesShown: number;
	/** Swarm critters killed. `kills` and `killsByKind.swarm` count a swarm once, when its last critter dies. */
	swarmCritterKills: number;
	/** Hits taken by the enemy kind behind them (`rusher`, `caster`, `swarm`, `guardian`...). */
	hitsByKind: Record<string, number>;
	swarmHits: number;
}

export interface PrizeOpened {
	chestId: string;
	roomId: RoomId;
	msIntoRun: number;
	/** The room is in this run's `changedRooms`. A prize from an older change still counts as a prize, not a detour to a new change. */
	changedThisGeneration: boolean;
}

export interface TellSeen {
	/** The room behind the tell. */
	roomId: RoomId;
	/** The icon over the door, or the room's tell-board arm. */
	via: 'door' | 'board';
	/** Where the heir stood. */
	fromRoomId: RoomId;
	msIntoRun: number;
}

export interface MagicRecord {
	/** Casts that fired (`spell:cast`). */
	casts: number;
	/** Cast presses magic/ refused (on cooldown). */
	castsRefused: number;
	/** Bolt bursts (`spell:attack`). */
	spellBursts: number;
	/** Enemies whose killing blow was a spell. */
	spellKills: number;
	/** Breakables (pots, brambles...) a spell broke. */
	spellSmashes: number;
	finds: { itemId: string; source: string; stack: number | null; roomId: RoomId | null; msIntoRun: number }[];
	findsBySource: Record<string, number>;
}

export interface StoryRecord {
	/** `bark:show` by channel (`bark`, `chronicle`). */
	barks: Record<string, number>;
	/** Talks the player started: interact on an NPC's own Talk prompt. Before version 3 this also counted `npcReplies`. */
	npcTalks: number;
	/** Of those, per NPC id. */
	talksByNpc: Record<string, number>;
	/** Lines an NPC spoke unasked (`npc:talked` with no Talk press behind it): the troll answering a short pouch, a spare or its gift. */
	npcReplies: number;
	storylets: number;
}

/**
 * How one heir's meeting with a guardian ended: guardian/'s outcome, or for a meeting it never
 * resolved, `died` (the heir fell in its room) or `fled` (they left it standing, fought or not).
 */
export type GuardianResult = 'spared' | 'slain' | 'paid' | 'passed' | 'fled' | 'died';

export interface GuardianRecord {
	/** Times the heir met a guardian (`guardian:encountered`). */
	attempts: number;
	/** `pouch`: coins carried on arrival, for the troll's toll (null before version 3). */
	encounters: { guardianId: string; roomId: RoomId | null; disposition: string; msIntoRun: number; pouch: number | null }[];
	yielded: number;
	outcomes: { guardianId: string; outcome: string; msIntoRun: number }[];
	sealBroken: boolean;
	/** Every fight, in order: from the guardian's first wind-up or the heir's first blow. */
	fights: GuardianFight[];
	/** Tolls paid (`guardian:toll`). */
	tolls: { guardianId: string; coins: number; msIntoRun: number }[];
	/** Pay presses the pouch couldn't cover (`pouch:refused`, reason `toll`). */
	tollsRefused: { coins: number; pouch: number; msIntoRun: number }[];
	/** One result per guardian met, written when the run ends (not for a run the tab closed on). */
	results: Record<string, GuardianResult>;
}

/** The troll's moves, read from guardian/'s sound cues. */
export type TrollMove = 'slam' | 'lob' | 'sweep';

export interface GuardianFight {
	guardianId: string;
	roomId: RoomId | null;
	startedMs: number;
	/** Fight start to the kneel (`guardian:yielded`). Null: it never knelt. */
	kneelMs: number | null;
	/** How the fight closed. Null while it is still open. */
	end: GuardianResult | null;
	/** Troll only. Wind-ups that came down: `slam` counts clubs that hit the deck, `stuck` the ones that missed and stuck there. */
	moves: { slam: number; stuck: number; lob: number; sweep: number };
	/** Troll only. Hits on the heir by the move behind them (a slam's shockwave counts as the slam). */
	landed: Record<TrollMove, number>;
	/** Hits and hearts the guardian took off the heir, and blows the heir landed on it. */
	hitsTaken: number;
	heartsLost: number;
	blows: number;
	/** The heir's hearts at the kneel, with their maximum. Null: it never knelt. */
	heartsAtKneel: number | null;
	maxHearts: number;
}

export type RiverRoute = 'south-bank' | 'islands' | 'ford';

/** M3a counters for one run. All empty for a run that never left the forest. */
export interface RiverRecord {
	/** Routes in the order the heir first set foot on them: a south-bank room, an island room, the old ford. */
	route: RiverRoute[];
	/** The river's turn at this heir's handoff (`region:event`), and which of its rooms they entered. Null: the river didn't turn. */
	turn: { kind: string; rooms: RoomId[]; roomsEntered: RoomId[] } | null;
	/** Waystones lit this run, and every trip between two. */
	waystonesLit: string[];
	waystoneUses: { from: string; to: string; msIntoRun: number }[];
	deflects: Deflects;
	/** Rooms entered whose state posts a perched caster, each counted once, and when the first was. */
	perchedRooms: number;
	firstPerchedMs: number | null;
}

export interface Deflects {
	/** Swings that reached a bolt too early or off-line: the bolt was only swatted. */
	swatted: number;
	/** Bolts sent back (`projectile:deflected`). Attempts are `swatted + returned`. */
	returned: number;
	/** Returned bolts that hit an enemy. */
	landed: number;
}

/** The M3a counters across every heir in an export (a reload's halves joined). */
export interface RiverSummary {
	/** Heirs who entered at least one river room. */
	riverRuns: number;
	/** One row per heir who met the troll, oldest first. */
	troll: TrollMeeting[];
	/** How many heirs ended each way. */
	trollResults: Partial<Record<GuardianResult, number>>;
	toll: { paid: number; coins: number; refused: number };
	deflects: Deflects & { runsWithPerched: number; runsThatDeflected: number };
	/** Heirs who set foot on each route. */
	routes: Record<RiverRoute, number>;
	/** The river's turns: handoffs it turned at, how many of those heirs entered a room it touched, and turns by kind. */
	turns: { offered: number; seen: number; byKind: Record<string, number> };
	waystones: { lit: number; uses: number; runsThatTravelled: number };
	/** Items granted per heir, oldest first (heirs who found none are left out). */
	itemsByGeneration: { generation: number; heir: string; items: string[] }[];
	/** The half-B counters (see GateSummary) for river rooms only. */
	changedRooms: { runsWithChanges: number; runsThatLooked: number; offered: number; entered: number; enteredAfterTell: number };
	/** Hits taken per river room: every visit, and this kingdom's first visit alone. */
	hitsPerRoom: Record<RoomId, { visits: number; hits: number; mean: number; firstVisitHits: number | null }>;
}

export interface TrollMeeting {
	generation: number;
	heir: string;
	disposition: string;
	/** Null: the run is still open, or the tab closed on it. */
	result: GuardianResult | null;
	pouchAtPost: number | null;
	tollPaid: number;
	/** This heir's troll fights. */
	fights: GuardianFight[];
}

export interface RoomVisit {
	roomId: RoomId;
	stateId: RoomStateId;
	/** stateId is not `base`. */
	changed: boolean;
	enteredMs: number;
	/** Null while the heir is still inside. */
	durationMs: number | null;
	pouchOnEntry: number;
	/** `player:damaged` events during this visit. */
	hitsTaken: number;
}

/** O9 proxy: the push-on-or-bank choice, which way to go, and whether to fight. */
export interface Decisions {
	/** Times the pouch went into the bank. */
	banked: number;
	/** Times the heir left a room with a bank while carrying coins. */
	pushedOn: number;
	/** Times the heir came back into a bank room carrying coins. */
	returnedWithCoins: number;
	/** Exits taken from a fork room (FORK_DOORS or more doors), not counting going back the way they came (#16). */
	routePicks: number;
	routes: RoutePick[];
	/** Rooms left (not by dying) with enemies still alive (#16). A swarm counts as one enemy. */
	fightsSkipped: number;
	skipped: FightSkipped[];
}

export interface RoutePick {
	/** The fork room. */
	roomId: RoomId;
	/** Where the heir went from it. */
	toRoomId: RoomId;
	msIntoRun: number;
}

export interface FightSkipped {
	roomId: RoomId;
	/** Enemies (swarms as one) still alive when the heir left. */
	enemiesLeft: number;
	msIntoRun: number;
}

export interface TimelineEntry {
	ms: number;
	type: string;
	roomId?: RoomId;
	detail?: string | number;
}

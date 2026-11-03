import type { RoomId, RoomStateId, Vec3 } from '@core/types';

/**
 * The exported JSON. Field-by-field reference and how to read it for the M1
 * gate: docs/playtest/telemetry.md. Bump TELEMETRY_VERSION on breaking changes.
 */
export const TELEMETRY_VERSION = 2;

export interface TelemetryExport {
	schema: 'ana-telemetry';
	version: typeof TELEMETRY_VERSION;
	exportedAt: string;
	/** Oldest first. The last one is the live session. */
	sessions: SessionReport[];
	/** The brief's difficulty targets, checked against every run in this export. */
	targets: TargetCheck[];
}

/** One difficulty target from 14-m2-brief.md. `met` is null when the export has no data for it yet. */
export interface TargetCheck {
	id: 'run-length' | 'first-run-length' | 'deaths-before-guardian' | 'bank-rate' | 'relic-to-bank' | 'forest-hits-first-visit' | 'changed-rooms-entered' | 'guardian-outcomes';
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
	startedAt: string;
	endedAt: string | null;
	/** Active ms from run:started to run:ended (or the last activity). */
	activeMs: number;
	pausedMs: number;
	/** Simulation ms reported by generation/ on run:ended (scaled by game speed). */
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
	 * active ms from the death to the press. Null for runs that didn't end in a death.
	 */
	continued: boolean | null;
	deathToContinueMs: number | null;
	/** Active ms from the previous run's death to this run:started / to this run's first input. */
	sincePreviousDeathMs: number | null;
	sincePreviousDeathToInputMs: number | null;
	death: DeathRecord | null;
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
	decisions: Decisions;
	/** Metres walked or dashed (teleports excluded). */
	distanceM: number;
	/** Bounded log of notable events. */
	timeline: TimelineEntry[];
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
	npcTalks: number;
	storylets: number;
}

export interface GuardianRecord {
	/** Times the heir met a guardian (`guardian:encountered`). */
	attempts: number;
	encounters: { guardianId: string; disposition: string; msIntoRun: number }[];
	yielded: number;
	outcomes: { guardianId: string; outcome: string; msIntoRun: number }[];
	sealBroken: boolean;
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

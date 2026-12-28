import { atAge, lookFor } from '@art/index';
import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel, isAdded } from '@core/danger';
import { forgetLife, lifeOf, mendLife, type Place } from '@core/life';
import { FALL_SECONDS, FALL_SLOW } from '@core/fall';
import { registerStrings, t } from '@core/strings';
import type { Grudge, HeirGift, RegionEvent } from '@core/kingdom';
import type { HeirLook, RoomId } from '@core/types';
import { ROOMS, START_ROOM, changeableRooms, settleGrudge, spawnsIn, wearerFor } from '../world/rooms';
import { giftFrom, giftTier, mayStay, nearlyBetter, readGift } from './gift';
import { grudgeAfter, killerId } from './grudge';
import { createHome, HOME_STRINGS } from './home';
import { HEIRLOOM, STRINGS, guardianForms, heirNote, sealsBrokenBy, tellTurn } from './notes';
import { SHORT_STRINGS, openingOf, shortNote } from './notes-short';
import { planHandoff } from './region';
import { resumePoint, type Resumed } from '../world/rooms/resume';
import { familyTale, TALE_SEAL, TALE_STRINGS } from './tale';
import { GUARDIAN_ROOMS, ageFor, emptyDeeds, guardianDeed, heirNameFor, type RoomChange, type RoomDeeds } from './rules';
import { STASH_STRINGS, createStashes } from './stashes';

/** Game seconds from death to the handoff: 1.85 on the clock, as the fall plays in slow motion. The 3 s generation card follows, well under the 10 s budget. */
export const HANDOFF_DELAY_S = FALL_SECONDS * FALL_SLOW;
/** Seconds a room a closed tab came back to must hold before it counts as safe to come back to again (#830). */
const HOLDS_S = 2;

/** The next heir, decided the moment the last one dies so a reload can't reroll it. */
interface Handoff {
	generation: number;
	heirName: string;
	changes: RoomChange[];
	/** `short` is absent in handoffs saved before #634. */
	note: { text: string; short?: string; author: string };
	/** The fallen heir's run, so `run:ended` still fires if a reload lands mid-handoff. */
	ended: { runId: string; durationMs: number };
	/** The river's turn at this handoff, decided with the heir. Absent in handoffs saved before M3a. */
	region?: { event: RegionEvent; changes: RoomChange[] } | null;
	/** What an heir who grew old at home leaves this one (#589). Absent after a fall. */
	gift?: HeirGift;
}

interface GenerationSlice {
	pending: Handoff | null;
	/** Changes made for each generation, for debugging and the future chronicle. */
	changes: Record<number, RoomChange[]>;
	/** Stash ids opened but not yet granted: the blade is handed over at the flare, so a reload mid-cinematic still grants it. */
	pendingGrants?: string[];
	/** The flood clock: the generation whose heir first entered the river, or null/absent. */
	riverReachedIn?: number | null;
	/**
	 * What the living heir has done in each room, kept here so a reload mid-run
	 * doesn't forget it (#373). Emptied at the handoff. Absent in older saves.
	 */
	deeds?: Record<RoomId, RoomDeeds>;
	/**
	 * The living heir's run so far, kept here so a reload mid-run doesn't start
	 * the count again (#392). Emptied at the handoff. Absent in older saves.
	 */
	run?: RunSoFar;
	/**
	 * A handoff applied behind the title and not yet told, so a reload there still tells it when play starts (#580).
	 * Absent the rest of the time.
	 */
	untold?: Applied;
	/** Every name an enemy with an heir's cape has had (#638), so none comes round again too soon. Absent until the first. */
	grudgeNames?: string[];
	/** The family has been told of the river seal by the fire (#803). Absent until it has. */
	told?: boolean;
}

/** What a handoff did, for `announceChanges`. */
interface Applied {
	changes: Required<RoomChange>[];
	region: RegionEvent | null;
}

interface RunSoFar {
	/** Coins this heir has banked. */
	banked: number;
	/** Seconds of game time played. The game clock starts at zero on every load, so the start time itself can't be kept. */
	playedS: number;
	/** This heir has been told the fire is lit at home (#589). */
	offered?: boolean;
}

/** What a life ended with, to plan by: where the heir fell or that they grew old at home, coins in the pouch, and who had their cape. */
interface Ending {
	roomId: RoomId | null;
	home: boolean;
	coins: boolean;
	grudge: Grudge | null;
	/** The one that felled them stood where nobody can walk (#725). */
	stoodOff: boolean;
}

/** A plan's changes as the family tree keeps them. */
const recorded = (changes: Required<RoomChange>[]) => changes.map(({ roomId, from, stateId, reason }) => ({ roomId, from, to: stateId, reason }));

/** A saved run as far as it makes sense: a hand-edited save can hold anything, and a bad count is a run just begun. */
function readRun(raw: unknown): RunSoFar {
	const { banked, playedS, offered } = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
	return { banked: count(banked), playedS: count(playedS), ...(offered === true && { offered }) };
}

/**
 * generation/ (#7): run lifecycle and the heir handoff. Records what each heir
 * did per room, and on death decides the next heir, the rooms that remember
 * them and the note they leave in the inherited chest.
 */
export function createGenerationSystem(): GameSystem {
	let ctx: GameContext;
	let slice: GenerationSlice;
	let runSeq = 0;
	/** When the run started on this session's clock: earlier than the load, by the time played before it. */
	let runStartS = 0;
	/** A run has started this session. Before that the saved run is not this clock's to overwrite. */
	let started = false;
	/** Deeds, banked coins or time played since the last save, so leaving the page saves them. */
	let unsaved = false;
	const offs: (() => void)[] = [];
	/** Swarm spawn groups already counted as a fight this run. */
	const swarmsFought = new Set<string>();
	let handoffAt: number | null = null;
	/** Generation waiting on the player's "Continue as <heir>" (`run:continue`), or null. */
	let awaitingContinue: number | null = null;
	let saveNextStep = false;
	/** The room a closed tab was to come back to couldn't be shown: start in the village instead, at the next step. */
	let astray = false;
	/** The heir's card is up. */
	let card = false;
	/** When a room a closed tab came back to counts as holding, or null. */
	let holdsAt: number | null = null;
	/** Where the heir came into this room, and where a closed tab would have come back to before that (#830). */
	let here: Place | null = null;
	let before: Place | null = null;
	let stashes: ReturnType<typeof createStashes>;
	let home: ReturnType<typeof createHome>;

	const deeds = (): Record<RoomId, RoomDeeds> => (slice.deeds ??= {});
	/** The room's deeds, to add to. */
	const deedsIn = (roomId: RoomId): RoomDeeds => {
		unsaved = true;
		return (deeds()[roomId] ??= emptyDeeds());
	};
	const runSoFar = (): RunSoFar => (slice.run ??= { banked: 0, playedS: 0 });
	/** An heir is out in the kingdom: not fallen, not home for good, and not waiting behind the Continue card. */
	const running = (): boolean => started && handoffAt === null && awaitingContinue === null && !home.staying;
	/** Between the handoff and the player's Continue nothing counts: the fallen heir is told and the next has not set out (#390). */
	const behindCard = (): boolean => awaitingContinue !== null;

	function changedThisGeneration(): RoomId[] {
		const { rooms, generation } = ctx.kingdom.get();
		return Object.entries(rooms)
			.filter(([, r]) => r.changedInGeneration === generation && r.stateId !== 'base')
			.map(([id]) => id);
	}

	function startRun(resumed: Resumed | null = null): void {
		const life = lifeOf(ctx.kingdom);
		// Not for an heir who hasn't left the village: a second tab would write a save that says nothing new, and the first would be out of date (#406).
		const setOut = life.at?.roomId !== START_ROOM || life.visited.length > 1 || life.smashed.length > 0;
		if (!resumed && setOut) forgetLife(ctx.kingdom);
		if (!card) life.begun = true;
		ctx.kingdom.tries = resumed ? ctx.kingdom.tries + 1 : 0;
		holdsAt = resumed ? ctx.time.elapsed + HOLDS_S : null;
		here = before = null;
		const save = ctx.kingdom.get();
		swarmsFought.clear();
		// A new heir's run is empty; after a reload it picks up where the save left it.
		runStartS = ctx.time.elapsed - runSoFar().playedS;
		started = true;
		ctx.bus.emit('run:started', { runId: `g${save.generation}-r${++runSeq}`, generation: save.generation, heirName: save.heir.name, ...(resumed && { resumed }) });
	}

	/** Coins this heir has brought home, with those in the pouch, and the seals they broke. */
	const life = () => ({ coins: runSoFar().banked + ctx.run.pouch, sealsBroken: sealsBrokenBy(ctx.kingdom.get()).length });

	/** The heir stays home for good (#589). Saved at once, so a reload mid-scene still hands the gift on. */
	function stayHome(): { giver: HeirLook; heir: HeirLook; heirName: string; gift: HeirGift } {
		ctx.bus.emit('bank:request', {});
		const save = ctx.kingdom.get();
		const giver = atAge(save.heir.look ?? lookFor(save.seed, save.generation, ageFor(save.generation)), 'old');
		const gift = giftFrom(save.heir.name, runSoFar().banked);
		endLife(null, { giver, gift });
		ctx.kingdom.save();
		return { giver, heir: nextLook(save.seed, save.generation + 1, true), heirName: slice.pending!.heirName, gift };
	}

	/** An heir raised by the fire sets out young; after a fall, whoever is next takes up the sword. */
	const nextLook = (seed: number, generation: number, raisedAtHome: boolean): HeirLook => lookFor(seed, generation, raisedAtHome ? 'young' : ageFor(generation));

	/** The heir died: write history and decide the next heir now, apply it at the handoff. */
	function recordDeath(roomId: RoomId | null): void {
		if (roomId) deedsIn(roomId).died = true;
		endLife(roomId);
		// Save after loot/ has moved the pouch into a relic on this same event.
		saveNextStep = true;
		handoffAt = ctx.time.elapsed + HANDOFF_DELAY_S;
	}

	/** The one that felled this heir stood where nobody can walk, so somebody must have the cape whatever its room turns into (#725). */
	let stoodOff = false;

	/** Whoever felled the heir keeps their cape (#638). Before the letter is written, so it can say who. */
	function holdGrudge(roomId: RoomId, sourceId: string): void {
		const save = ctx.kingdom.get();
		const names = (slice.grudgeNames ??= []);
		const room = ROOMS[roomId];
		const stateId = save.rooms[roomId]?.stateId ?? 'base';
		const killer = killerId(sourceId);
		const spawns = room ? spawnsIn(room, stateId, dangerLevel(save), save.seed) : [];
		const wearer = room && wearerFor(room, stateId, spawns, killer.slice(roomId.length + 1));
		// Weak on a first look at the river, or a stand-in for a caster there: it takes a cape as the one the next heir finds in its place.
		const listed = spawns.find((s) => `${roomId}:${s.id}` === killer)?.kind;
		const next = grudgeAfter(save, { roomId, area: room?.area, sourceId, wearer, kind: listed === 'rusher' || listed === 'caster' ? listed : ctx.entities.damageables.get(killer)?.subkind }, names);
		if (next === (save.grudge ?? null)) return;
		stoodOff = !!wearer;
		if (next) names.push(next.name);
		setGrudge(next);
	}

	function setGrudge(grudge: Grudge | null): void {
		ctx.kingdom.update((s) => {
			if (grudge) s.grudge = grudge;
			else delete s.grudge;
		});
	}

	/** How this session's last heir fell, until the handoff. */
	let ending: Ending | null = null;

	/** Decide the rooms that change for the next heir, and the note. */
	function plan({ roomId, home, coins, grudge, stoodOff }: Ending): Pick<Handoff, 'region' | 'note'> & { changes: Required<RoomChange>[] } {
		const save = ctx.kingdom.get();
		const { changes, region } = planHandoff({
			rooms: ROOMS,
			records: save.rooms,
			deeds: deeds(),
			seed: save.seed,
			generation: save.generation + 1,
			regionEvents: save.regionEvents,
			riverReachedIn: slice.riverReachedIn ?? null,
			peaceful: home,
		});
		const turn = region?.changes ?? [];
		// A grudge ends where none of its kind will stand (#638). An heir who comes home leaves theirs to the next.
		const den = grudge && ROOMS[grudge.roomId];
		if (grudge) {
			const stateId = [...changes, ...turn].filter((c) => c.roomId === grudge.roomId).at(-1)?.stateId ?? save.rooms[grudge.roomId]?.stateId ?? 'base';
			// loot/ may have given it the relic since the ending was written.
			const held = { ...grudge, relicId: save.grudge?.relicId ?? grudge.relicId };
			setGrudge(den ? settleGrudge(held, den, stateId, dangerLevel(save), save.seed, save.systems, stoodOff) : null);
		}
		// Only this heir's own: an older one has been told already.
		const thief = save.grudge?.generation === save.generation ? { name: save.grudge.name, coins } : undefined;
		// The note names one room of the river's turn, one the family has seen, or none if it has seen none (#212, #359).
		const boat = save.rooms['fishers-hut']?.firstVisitedIn === save.generation;
		const letter = heirNote(ROOMS, roomId, changes, tellTurn(turn, save.rooms), save.stashes, save.generation, deeds(), guardianForms(ROOMS, deeds(), save.guardians), sealsBrokenBy(save), home, thief, boat);
		const short = shortNote(ROOMS, { fellIn: roomId, home, changes, turn: turn.filter((c) => save.rooms[c.roomId]?.visited), seals: sealsBrokenBy(save), stashes: save.stashes, generation: save.generation, boat, thief: thief?.name });
		return { region, changes, note: { text: letter, short, author: save.heir.name } };
	}

	/** Write this heir's history and decide the next one. `home`: they grew old by the fire. */
	function endLife(roomId: RoomId | null, home?: { giver: HeirLook; gift: HeirGift }): void {
		const save = ctx.kingdom.get();
		for (const id of ctx.run.roomsVisited) deedsIn(id).visited = true;
		const generation = save.generation + 1;
		ending = { roomId, home: home !== undefined, coins: ctx.run.pouch > 0, grudge: save.grudge ?? null, stoodOff };
		stoodOff = false;
		const next = plan(ending);
		slice.pending = {
			generation,
			heirName: heirNameFor(save.seed, generation),
			...(home && { gift: home.gift }),
			ended: { runId: ctx.run.runId, durationMs: Math.round((ctx.time.elapsed - runStartS) * 1000) },
			...next,
		};
		ctx.kingdom.update((s) => {
			s.history.push({
				generation: s.generation,
				heirName: s.heir.name,
				cause: home ? 'banked' : 'died',
				roomId,
				coinsBanked: runSoFar().banked,
				coinsLost: home ? 0 : ctx.run.pouch,
				// What this heir's deeds changed for the next one, for the family tree.
				look: home?.giver ?? s.heir.look,
				...(home && { gift: { tier: home.gift.tier, to: heirNameFor(s.seed, generation) } }),
				changes: recorded(next.changes),
				letter: next.note.text,
			});
		});
	}

	/** Something came to light after the heir fell: a guardian slain by what was still in the air (#659), or coins in the pile. Plan again, so the letter tells it. */
	function retell(): void {
		if (!ending || !slice.pending) return;
		const next = plan(ending);
		Object.assign(slice.pending, next);
		ctx.kingdom.update((s) => {
			const record = s.history.at(-1);
			if (record?.generation === s.generation) Object.assign(record, { changes: recorded(next.changes), letter: next.note.text });
		});
	}

	/** Make the pending heir current: new generation, changed rooms, refilled chest. Returns the changes made, with `from` filled in. */
	/** `later`: the title is up, so what it did is kept in the save until it can be told. */
	function applyHandoff(later = false): Applied {
		const next = slice.pending;
		if (!next) return slice.untold ?? { changes: [], region: null };
		ctx.bus.emit('run:ended', { ...next.ended, cause: next.gift ? 'banked' : 'died' });
		ctx.kingdom.update((s) => {
			s.generation = next.generation;
			s.heir = { name: next.heirName, generation: next.generation, look: nextLook(s.seed, next.generation, next.gift !== undefined) };
			// One life only: what is left of an older gift goes with the heir who carried it.
			if (next.gift) s.gift = next.gift;
			else delete s.gift;
			s.inheritedChest = { itemId: HEIRLOOM, note: next.note, opened: false };
			if (next.region) s.regionEvents.push(next.region.event);
		});
		const made = [...next.changes, ...(next.region?.changes ?? [])].map((change) => {
			const rec = ctx.kingdom.room(change.roomId);
			const from = rec.stateId;
			rec.stateId = change.stateId;
			rec.changedInGeneration = next.generation;
			return { ...change, from };
		});
		slice.changes[next.generation] = made;
		slice.pending = null;
		ending = null;
		// The fallen heir's deeds and run are spent; the next heir starts with none.
		slice.deeds = {};
		delete slice.run;
		const applied: Applied = { changes: made, region: next.region?.event ?? null };
		if (later) slice.untold = applied;
		ctx.kingdom.save();
		return applied;
	}

	/** The river's turn, then one `room:changed` per change, after `generation:started` so listeners see the new generation. */
	function announceChanges({ changes, region }: Applied): void {
		const { generation } = ctx.kingdom.get();
		if (region) ctx.bus.emit('region:event', region);
		for (const { roomId, from, stateId, reason } of changes) ctx.bus.emit('room:changed', { roomId, from, to: stateId, generation, reason });
	}

	function announceGeneration(): void {
		const save = ctx.kingdom.get();
		ctx.bus.emit('generation:started', { generation: save.generation, heirName: save.heir.name, changedRooms: changedThisGeneration() });
	}

	function handoff(): void {
		handoffAt = null;
		const applied = applyHandoff();
		announceGeneration();
		announceChanges(applied);
		// The next run waits for the player to choose to continue: that choice is the prototype's "started run 2" signal.
		awaitingContinue = ctx.kingdom.get().generation;
	}

	function continueRun(generation: number): void {
		if (awaitingContinue === null || generation !== awaitingContinue) return;
		awaitingContinue = null;
		// Nothing between the handoff and the player's choice is the new heir's doing.
		slice.deeds = {};
		delete slice.run;
		startRun();
	}

	function openInheritedChest(): void {
		const chest = ctx.kingdom.get().inheritedChest;
		if (chest.opened) return;
		const { itemId, note } = chest;
		ctx.kingdom.update((s) => {
			s.inheritedChest.opened = true;
		});
		ctx.kingdom.save();
		// magic/ records the grant in kingdom.items and .finds.
		if (itemId) ctx.bus.emit('item:granted', { itemId, source: 'inherited-chest' });
		if (note) ctx.bus.emit('note:shown', { text: note.short ?? openingOf(note.text), author: note.author });
	}

	return {
		id: 'generation',
		init(c) {
			ctx = c;
			registerStrings({ ...STRINGS, ...SHORT_STRINGS, ...STASH_STRINGS, ...HOME_STRINGS, ...TALE_STRINGS });
			stashes = createStashes(c, () => (slice.pendingGrants ??= []));
			slice = c.kingdom.slice<GenerationSlice>('generation', () => ({ pending: null, changes: {} }));
			if (c.kingdom.get().gift !== undefined) c.kingdom.update((s) => void (s.gift = readGift(s.gift)));
			home = createHome(c, {
				open: () => running() && mayStay(life()),
				coins: () => life().coins,
				gift: () => ({ tier: giftTier(life().coins), nearly: nearlyBetter(life().coins) }),
				offered: () => runSoFar().offered === true,
				offer: () => {
					runSoFar().offered = true;
					// Once a life: a tab killed after the line must not say it again.
					c.kingdom.save();
				},
				stay: stayHome,
				done: handoff,
				untold: () => running() && !slice.told && c.kingdom.get().seals[TALE_SEAL]?.broken === true,
				tale: () => {
					const save = c.kingdom.get();
					const looks = new Map(save.history.map((r) => [r.generation, r.look]));
					const lookOf = (generation: number): HeirLook => looks.get(generation) ?? lookFor(save.seed, generation, ageFor(generation));
					looks.delete(save.generation);
					return {
						deeds: familyTale(save),
						teller: save.heir.look ?? lookFor(save.seed, save.generation, ageFor(save.generation)),
						family: [...looks.keys()].sort((a, b) => a - b).map(lookOf),
					};
				},
				told: () => {
					slice.told = true;
					c.kingdom.save();
				},
			});
			// A deed saved before a field was added still reads whole.
			for (const [roomId, d] of Object.entries(deeds())) deeds()[roomId] = { ...emptyDeeds(), ...d };
			if (slice.run !== undefined) slice.run = readRun(slice.run);
			mendLife(c.kingdom);
			c.bus.on('kingdom:saved', () => void (unsaved = false));
			// Smashing and fighting don't save on their own, and a reload should keep them: save on the way out, as loot/ does.
			// Only what this tab did since its last save. A tab left hidden doesn't step, so closing it
			// writes nothing over a newer save from another tab (#403).
			const onHide = () => {
				if (unsaved) c.kingdom.save();
			};
			const onVisibility = () => document.visibilityState === 'hidden' && onHide();
			if (typeof window !== 'undefined') {
				window.addEventListener('pagehide', onHide);
				document.addEventListener('visibilitychange', onVisibility);
				offs.push(
					() => window.removeEventListener('pagehide', onHide),
					() => document.removeEventListener('visibilitychange', onVisibility),
				);
			}
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice<GenerationSlice>('generation', () => ({ pending: null, changes: {} }));
				handoffAt = null;
				awaitingContinue = null;
				home.reset();
				swarmsFought.clear();
				runStartS = c.time.elapsed;
				// The player asked for this kingdom, so it is saved on the way out and a reload keeps it, seed and all (#391).
				unsaved = true;
				stashes.leave();
			});
			c.bus.on('room:entered', ({ roomId, stateId }) => {
				stashes.enter(roomId, stateId);
				home.enter(roomId);
			});
			c.bus.on('room:exited', () => {
				stashes.leave();
				home.leave();
			});

			c.bus.on('game:ready', () => {
				// A heir who died just before a reload still hands over; nothing rerolls.
				const applied = applyHandoff(c.options.title);
				const save = c.kingdom.get();
				if (save.generation === 1 && !save.inheritedChest.itemId && !save.inheritedChest.opened) {
					c.kingdom.update((s) => {
						s.inheritedChest = { itemId: HEIRLOOM, note: { text: t('note.founder'), author: t('note.founder.author') }, opened: false };
					});
				}
				// M1 saves and fresh kingdoms have no look yet; it's deterministic, so writing it late changes nothing.
				if (!save.heir.look) c.kingdom.update((s) => void (s.heir.look = lookFor(s.seed, s.generation, ageFor(s.generation))));
				const begin = () => {
					// The same life goes on: no card, and nothing new to tell.
					const back = slice.untold ? null : resumePoint(c);
					if (!back) {
						announceGeneration();
						announceChanges(applied);
					}
					if (slice.untold) {
						delete slice.untold;
						c.kingdom.save();
					}
					stashes.resume();
					startRun(back);
				};
				// The title (#580) reads the save this has just brought up to date, and play waits for it.
				if (c.options.title) c.bus.on('title:closed', begin);
				else begin();
			});

			// A cracked wall also reports wall:broken; count it once. Brambles weigh less (see BRAMBLES_PER_SMASH).
			c.bus.on('breakable:smashed', ({ id, roomId, kind }) => {
				if (behindCard()) return;
				lifeOf(c.kingdom).smashed.push(id);
				if (kind === 'bramble') deedsIn(roomId).brambles++;
				else if (kind !== 'cracked-wall') deedsIn(roomId).smashed++;
			});
			c.bus.on('wall:broken', ({ roomId }) => void (behindCard() || deedsIn(roomId).smashed++));
			// A swarm is one fight, not one per critter: its ids are `<room>:<spawn>.<n>`.
			c.bus.on('enemy:died', ({ id, kind, roomId }) => {
				// Danger adds enemies to every fight (#569); counting them would tip every room towards changing.
				if (behindCard() || isAdded(id)) return;
				if (kind === 'swarm') {
					const group = id.replace(/\.\d+$/, '');
					if (swarmsFought.has(group)) return;
					swarmsFought.add(group);
				}
				deedsIn(roomId).fought++;
			});
			// Ember hits scorch the room they land in; heavy use reads as a fight there.
			c.bus.on('spell:attack', () => {
				const roomId = c.entities.currentRoomId;
				if (roomId && !behindCard()) deedsIn(roomId).burned++;
			});
			c.bus.on('room:entered', ({ roomId, doorId, spawn }) => {
				if (behindCard()) return;
				const life = lifeOf(c.kingdom);
				before = life.at;
				life.at = here = { roomId, doorId, x: spawn.x, z: spawn.z };
				if (!life.visited.includes(roomId)) life.visited.push(roomId);
				deedsIn(roomId).visited = true;
				if (ROOMS[roomId]?.area === 'river' && slice.riverReachedIn == null) slice.riverReachedIn = c.kingdom.get().generation;
			});
			c.bus.on('generation:started', () => void (card = true));
			c.bus.on('intro:finished', () => {
				card = false;
				if (!started) return;
				lifeOf(c.kingdom).begun = true;
				c.kingdom.save();
			});
			c.bus.on('run:continue', () => void (card = false));
			// A closed tab gets nobody out of a fight that holds them: they come back to the room before, and it starts over (#830).
			const holdBack = (on: boolean) => {
				if (behindCard()) return;
				lifeOf(c.kingdom).at = on ? before : here;
				c.kingdom.save();
			};
			c.bus.on('guardian:encountered', ({ disposition }) => void (disposition !== 'friendly' && holdBack(true)));
			c.bus.on('guardian:resolved', ({ roomId }) => void (roomId === here?.roomId && holdBack(false)));
			c.bus.on('surprise:started', ({ event }) => void (event === 'ambush' && holdBack(true)));
			c.bus.on('surprise:ended', ({ event, roomId }) => void (event === 'ambush' && roomId === c.entities.currentRoomId && holdBack(false)));
			c.bus.on('run:astray', () => void (astray = true));
			// A guardian's outcome is a deed in its room and the rooms that answer it (GUARDIAN_ROOMS).
			c.bus.on('guardian:resolved', ({ guardianId, roomId, outcome }) => {
				const deed = guardianDeed(outcome);
				if (!deed || behindCard()) return;
				for (const id of [roomId, ...(GUARDIAN_ROOMS[guardianId] ?? [])]) deedsIn(id).guardian = deed;
				if (handoffAt !== null) retell();
				// guardian/ saved before it sent this, so save again: a reload right after must not lose the deed.
				c.kingdom.save();
			});
			c.bus.on('loot:banked', ({ amount }) => {
				if (behindCard()) return;
				runSoFar().banked += amount;
				// loot/ saved the bank before it sent this, so the count goes out with the next save.
				unsaved = true;
			});
			c.bus.on('player:died', ({ roomId, sourceId }) => {
				if (home.staying) return;
				home.reset();
				if (handoffAt !== null || awaitingContinue !== null) return;
				const fellIn = roomId || c.entities.currentRoomId;
				if (fellIn) holdGrudge(fellIn, sourceId);
				recordDeath(fellIn);
			});
			// loot/ turns the pouch and any loose coins into the relic after recordDeath, so its count is the true one (#212).
			c.bus.on('relic:dropped', ({ coins }) => {
				c.kingdom.update((s) => {
					const record = s.history.at(-1);
					if (record?.generation === s.generation && record.cause === 'died') record.coinsLost = coins;
				});
				// Coins the pouch didn't hold at the fall: loose ones, or a late kill's. The letter speaks of coins or doesn't, so write it again.
				if (!ending || ending.coins || coins <= 0) return;
				ending.coins = true;
				retell();
				saveNextStep = true;
			});
			// The Family tab says who brought an heir's coins back.
			c.bus.on('relic:recovered', ({ coins, fromGeneration }) => {
				c.kingdom.update((s) => {
					const record = [...s.history].reverse().find((r) => r.generation === fromGeneration);
					if (record) (record.recovered ??= []).push({ coins, by: s.heir.name });
				});
				// loot/ saved the relic gone just before this; keep the two together.
				c.kingdom.save();
			});
			// The Family tab says who took the cape back, and from what.
			c.bus.on('grudge:beaten', ({ name, heirName, fromGeneration }) => {
				c.bus.emit('bark:show', { id: 'grudge.home', text: t('grudge.home', { heir: heirName }), speaker: null, position: null, durationMs: 3500, channel: 'bark' });
				c.kingdom.update((s) => {
					const record = [...s.history].reverse().find((r) => r.generation === fromGeneration);
					if (record) record.cape = { by: s.heir.name, from: name };
				});
				c.kingdom.save();
			});
			c.bus.on('chest:opened', ({ kind }) => {
				if (kind === 'inherited') openInheritedChest();
			});

			c.bus.on('heir:hurried', () => {
				if (handoffAt !== null) handoffAt = c.time.elapsed;
			});
			c.bus.on('run:continue', ({ generation }) => continueRun(generation));
			c.debug.action('continueRun', (() => c.bus.emit('run:continue', { generation: c.kingdom.get().generation })) as never);
			c.debug.expose('awaitingContinue', () => awaitingContinue);
			c.debug.action('nextGeneration', (() => {
				if (awaitingContinue !== null || home.staying) return;
				if (handoffAt === null) recordDeath(c.entities.currentRoomId);
				handoff();
			}) as never);
			c.debug.expose('generationChanges', () => slice.changes);
			c.debug.expose('pendingHeir', () => slice.pending);
			c.debug.expose('deeds', () => deeds());
			c.debug.expose('runSoFar', () => runSoFar());
			c.debug.expose('history', () => c.kingdom.get().history);
			c.debug.expose('regionEvents', () => c.kingdom.get().regionEvents);
			c.debug.expose('riverReachedIn', () => slice.riverReachedIn ?? null);
			c.debug.expose('changeableRooms', () => changeableRooms().map((r) => r.id));
		},
		update() {
			if (astray) {
				astray = false;
				startRun();
			}
			if (saveNextStep) {
				saveNextStep = false;
				ctx.kingdom.save();
			}
			if (running()) {
				runSoFar().playedS = ctx.time.elapsed - runStartS;
				// The time played saves nothing by itself: it goes out with the next save, or on the way out of the page (#392).
				unsaved = true;
			}
			if (handoffAt !== null && ctx.time.elapsed >= handoffAt) handoff();
			home.update();
			stashes.update(!home.staying && !home.telling && handoffAt === null && awaitingContinue === null && (ctx.entities.player?.controllable ?? false));
		},
		frame(_alpha, realDt) {
			// Here and not in update(), so a room where some system fails at every step never counts as holding.
			if (holdsAt !== null && ctx.time.elapsed >= holdsAt && ctx.entities.currentRoomId) {
				holdsAt = null;
				ctx.kingdom.tries = 0;
			}
			stashes.frame(realDt);
			home.frame(realDt);
		},
		dispose() {
			for (const off of offs) off();
			home?.dispose();
		},
	};
}

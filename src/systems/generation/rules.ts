import type { RoomRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { ChangeReason, GuardianOutcome, HeirAge, RoomArea, RoomId, RoomStateId } from '@core/types';
import type { RoomDef, RoomStateDef } from '../world/rooms';

/**
 * Pure rules for what the kingdom remembers between heirs. Kept free of the
 * context so the same deeds and seed always give the same kingdom.
 */

/** What one heir did in one room during their run. */
export interface RoomDeeds {
	died: boolean;
	/** Breakables smashed and cracked walls broken, brambles aside. */
	smashed: number;
	/** Brambles broken. Every `BRAMBLES_PER_SMASH` count as one smash, so a thorny room doesn't always lean cleared. */
	brambles: number;
	/** Enemies killed; a swarm counts once per spawn group. */
	fought: number;
	/** Ember hits (`spell:attack`). Every `EMBER_PER_FIGHT` count as one fight. */
	burned: number;
	visited: boolean;
	/** How a guardian encounter in or answering this room ended this run, if it left a deed. */
	guardian: GuardianDeed | null;
}

/** Guardian outcomes that change rooms. `passed` leaves things as they are. */
export type GuardianDeed = Extract<ChangeReason, 'spared' | 'slain' | 'paid'>;

/** Deeds only an event can supply: a guardian's outcome or the river's turn. */
export const EVENT_REASONS: readonly ChangeReason[] = ['spared', 'slain', 'paid', 'flood'];

/** A guardian outcome in its room outweighs a death, so the bridge always answers the troll. */
export const GUARDIAN_SCORE = 200;

/**
 * Rooms besides the guardian's own that answer its outcome, keyed by guardian id.
 * The troll's outcome also changes bridge-foot (its garden or its cairn, W2-03).
 */
export const GUARDIAN_ROOMS: Record<string, readonly RoomId[]> = {
	troll: ['bridge-foot'],
};

export function guardianDeed(outcome: GuardianOutcome): GuardianDeed | null {
	return outcome === 'passed' ? null : outcome;
}

/**
 * A state reached only through its deed: every deed it lists is a guardian outcome
 * or `flood`. Chance and the area fill never pick it, so the bridge answers only the
 * troll and floods come only with the river's turn.
 */
export function reservedState(state: RoomStateDef | undefined): boolean {
	return Boolean(state?.deeds?.length && state.deeds.every((r) => EVENT_REASONS.includes(r)));
}

/** Moved to core so `room:changed` can carry it. Re-exported for existing imports. */
export type { ChangeReason };

export interface RoomChange {
	roomId: RoomId;
	/** The state the room leaves. Absent in changes saved before M2: read it as `base`. */
	from?: RoomStateId;
	stateId: RoomStateId;
	reason: ChangeReason;
}

export const MIN_CHANGES = 2;
export const MAX_CHANGES = 3;
/** Most rooms a peaceful ending changes (#589): the kingdom answers a fall more loudly, so falling keeps its own reward. */
export const PEACEFUL_CHANGES = 2;
/** Ember hits in one room that count as one fight, so heavy Ember use favours a scorched state. */
export const EMBER_PER_FIGHT = 3;
/** Brambles that count as one smash: they are 1 hp and everywhere in the forest. */
export const BRAMBLES_PER_SMASH = 3;

export function emptyDeeds(): RoomDeeds {
	return { died: false, smashed: 0, brambles: 0, fought: 0, burned: 0, visited: false, guardian: null };
}

function smashes(d: RoomDeeds): number {
	return d.smashed + Math.floor(d.brambles / BRAMBLES_PER_SMASH);
}

function fights(d: RoomDeeds): number {
	return d.fought + Math.floor(d.burned / EMBER_PER_FIGHT);
}

/** How strongly a room remembers the heir. A guardian's outcome, then dying there, outweigh everything else. */
export function deedScore(d: RoomDeeds): number {
	return (d.guardian ? GUARDIAN_SCORE : 0) + (d.died ? 100 : 0) + 3 * smashes(d) + 3 * fights(d) + (d.visited ? 1 : 0);
}

/**
 * Every deed the heir left in a room, strongest first, then the quiet ones:
 * `visited` and `time` stand in for each other, so a room nobody touched
 * still prefers its overgrown or flooded state.
 */
export function reasonsFor(d: RoomDeeds): ChangeReason[] {
	const out: ChangeReason[] = [];
	if (d.guardian) out.push(d.guardian);
	if (d.died) out.push('died');
	if (smashes(d) > 0) out.push('smashed');
	if (fights(d) > 0) out.push('fought');
	if (d.visited) out.push('visited', 'time');
	else out.push('time', 'visited');
	return out;
}

export function reasonFor(d: RoomDeeds): ChangeReason {
	return reasonsFor(d)[0]!;
}

/**
 * States a room in `current` may move to in `generation`: never `base`, never
 * where it is, only states that list `current` in `from` (default `['base']`)
 * and are old enough.
 */
export function successorsOf(room: RoomDef, current: RoomStateId, generation: number): RoomStateId[] {
	return Object.entries(room.states)
		.filter(([id, s]) => id !== 'base' && id !== current && (s.from ?? ['base']).includes(current) && generation >= (s.minGeneration ?? 2))
		.map(([id]) => id);
}

/** The successors that suit the strongest deed any of them answers to; all of them if none do. */
export function favouredStates(room: RoomDef, successors: RoomStateId[], d: RoomDeeds): RoomStateId[] {
	for (const reason of reasonsFor(d)) {
		const matching = successors.filter((id) => room.states[id]?.deeds?.includes(reason));
		if (matching.length) return matching;
	}
	return successors;
}

/**
 * Pick 2-3 rooms to change for the heir of `generation`, from rooms whose
 * current state has a successor. A guardian's outcome leads (but only in a room
 * with a state that answers it), then the room the last heir died in, then rooms
 * they smashed up or fought through. The rest are filled from rooms the family
 * has entered, favouring the area the heir died in, then by `rng`. Each picks
 * the state whose `deeds` best match what the heir did there. Changes are
 * permanent and only move forward along `from` chains: a room never goes back
 * to base or rerolls. Reserved states (see `reservedState`) need their deed.
 */
export function chooseChanges(opts: {
	rooms: Record<RoomId, RoomDef>;
	records: Record<RoomId, RoomRecord | undefined>;
	deeds: Record<RoomId, RoomDeeds | undefined>;
	generation: number;
	rng: Rng;
	/** The heir grew old at home instead of falling. */
	peaceful?: boolean;
}): Required<RoomChange>[] {
	const { rooms, records, deeds, generation, rng, peaceful = false } = opts;
	const diedIn = Object.keys(deeds).find((id) => deeds[id]?.died);
	const deathArea: RoomArea | undefined = diedIn ? rooms[diedIn]?.area : undefined;
	const candidates = Object.values(rooms)
		.map((room) => {
			const current = records[room.id]?.stateId ?? 'base';
			const heard = deeds[room.id] ?? emptyDeeds();
			const states = successorsOf(room, current, generation).filter((id) => {
				const s = room.states[id];
				return !reservedState(s) || (heard.guardian !== null && Boolean(s?.deeds?.includes(heard.guardian)));
			});
			// A guardian outcome counts only where some state answers it (the stag's room has none).
			const answered = heard.guardian !== null && states.some((id) => room.states[id]?.deeds?.includes(heard.guardian!));
			const d = answered ? heard : { ...heard, guardian: null };
			const entered = d.visited || Boolean(records[room.id]?.visited);
			const affinity = (entered ? 2 : 0) + (deathArea && room.area === deathArea ? 1 : 0);
			return { room, current, d, score: deedScore(d), affinity, states };
		})
		.filter((c) => c.states.length > 0);
	// Shuffle first so equal ranks break by seed, then a stable sort by score and area.
	const ranked = rng.shuffle(candidates).sort((a, b) => b.score - a.score || b.affinity - a.affinity);
	const withDeeds = ranked.filter((c) => c.score > 0).length;
	const count = Math.min(ranked.length, Math.max(MIN_CHANGES, Math.min(peaceful ? PEACEFUL_CHANGES : MAX_CHANGES, withDeeds)));
	return ranked.slice(0, count).map((c) => ({
		roomId: c.room.id,
		from: c.current,
		stateId: rng.pick(favouredStates(c.room, c.states, c.d)),
		reason: reasonFor(c.d),
	}));
}

const NAMES = ['Bryn', 'Cael', 'Della', 'Edmund', 'Fenna', 'Gareth', 'Hild', 'Iwan', 'Jory', 'Kestra', 'Lowen', 'Maud', 'Nye', 'Osric', 'Petra'];
const NUMERALS = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];

/**
 * The heir of `generation` (2+) for a kingdom seed. Generation 1 is the
 * founder's heir from the save. Names repeat with a numeral once the list runs out.
 */
export function heirNameFor(seed: number, generation: number): string {
	const names = new Rng(seed).fork('generation:names').shuffle(NAMES);
	const i = Math.max(0, generation - 2);
	const name = names[i % names.length] ?? 'Heir';
	const round = Math.floor(i / names.length) + 1;
	return name + (NUMERALS[round - 1] ?? ` ${round}`);
}

const AGES: readonly HeirAge[] = ['young', 'adult', 'old'];

/** Each heir takes up the sword at a different age, so the line reads young, adult, old, then round again. */
export function ageFor(generation: number): HeirAge {
	return AGES[(Math.max(1, generation) - 1) % AGES.length]!;
}

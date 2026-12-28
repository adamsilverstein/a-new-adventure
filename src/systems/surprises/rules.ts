import type { SurpriseKind } from '@core/events';
import type { KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS } from '../world/rooms';
import type { Spot } from '../world/rooms/danger';

export const SURPRISE = {
	/** Rooms that could hold it, walked into before it may spring, picked in this range for each heir. The first of a family learns the plain game first. */
	rooms: [0, 1],
	firstRooms: [1, 3],
	/** Hearts the heir must have left: nobody close to death is ambushed. */
	hearts: 2,
	/** Metres from every door for it to start, so an heir who runs for one still sees the birds go up before the planks come down. */
	startGap: 4.6,
	/** Metres from a door at which the planks come down in front of the heir: near, but never on them. */
	doorGap: 1.6,
	/** Seconds of quiet in the cleared room, then of dread before the doors slam, then to the first wave, and between waves. */
	quiet: 0.3,
	/** Seconds before looking again whether whoever is left in the room is out of the heir's way: it is a slow question. */
	again: 1,
	/** Seconds an ambush waits for clear floor round the heir. After that it takes the best places left. The doors are open all the while. */
	patience: 6,
	/** Seconds in the room before a runaway comes out among enemies who haven't noticed the heir, and the metres it keeps from them where it comes out and where it dives in. */
	among: 2,
	clear: 3,
	dread: 1.5,
	/** Of the dread, the part before the birds go up: the eyes have it to themselves. */
	hush: 0.3,
	warning: 0.5,
	between: 1,
	/** Seconds left alone after a chest, a shrine or a gift, to read what it was. */
	reading: 7,
	/** The doors open after this long whatever happens, so nothing can lock an heir in: real seconds, at any game speed, while the game isn't paused. */
	limit: 90,
	/** And after this long with no enemy near the heir or attacking them, counted the same way. */
	idle: 20,
	/** And sooner, counted the same way, when water lies between the heir and everyone left and none of them is shooting over it. */
	apart: 5,
	near: 4,
	/** Metres inside the bridge foot at which those the heir ran past catch up. */
	caughtGap: 2.5,
	/** Hearts back for seeing it through. */
	heal: 1,
} as const;

/** What an heir's life has held, in `kingdom.systems.surprises`. `last` outlives them. */
export interface SurprisesSlice {
	generation: number;
	/** Rooms walked into so far that could have held it. */
	rooms: number;
	done: boolean;
	last: { event: SurpriseKind; roomId: RoomId } | null;
	/** The last traveller met. They outlive the heir who met them. */
	traveller?: TravellerRecord | null;
	/** The life each kind was last met in. */
	met?: Partial<Record<SurpriseKind, number>>;
	/** River rooms this heir last left with somebody standing who could have followed (#747). */
	ranPast?: RoomId[];
	/** And they have caught up with them. */
	caught?: boolean;
	/** Or have let them go, too hurt to be caught. */
	letGo?: boolean;
	/** What runaways got away with, each until a later heir finds it. */
	hoards?: Hoard[];
}

/** A chest dropped in the hedge, half empty. */
export interface Hoard extends Spot {
	/** Whose life it was, and the name of the heir it got away from. */
	generation: number;
	heir: string;
	roomId: RoomId;
	coins: number;
}

export interface TravellerRecord extends Spot {
	/** Whose life it was, and their name for the village to remember. */
	generation: number;
	heir: string;
	roomId: RoomId;
	helped: boolean;
	/** The generation the purse went to. */
	repaid: number | null;
	/** An heir has read the cairn. */
	mourned: boolean;
	/** Where they are in the room as it was when last looked: looking takes a while. */
	rest?: { stateId: RoomStateId; at: Spot | null };
}

/** Where both ways along the river meet, and whoever an heir ran past on them catches up (#747). */
export const CATCH_UP: RoomId = 'bridge-foot';
/** Rooms with somebody left standing before that happens. */
const RAN_PAST = 3;

/** Whether those the heir ran past catch up with them: once in a life, whatever surprise it has held, unless they let the heir go for being too hurt, and never again once the family has met Old Tollan, so the walk back to him stays free. */
export const catchesUp = (s: SurprisesSlice, guardians: Record<string, { met: readonly number[] }>): boolean =>
	!s.caught && !s.letGo && (s.ranPast?.length ?? 0) >= RAN_PAST && !guardians.troll?.met.length;

/**
 * Rooms, by state, where a runaway finds a way past the heir from hardly anywhere they may stand, at most 2 of 20 places in play at 1280x720:
 * too little dry floor between two hedges in view.
 */
const TIGHT: Readonly<Record<RoomId, readonly RoomStateId[]>> = {
	'mossy-bridge': ['base'],
	'ferry-landing': ['flooded'],
	'drowned-orchard': ['base', 'overgrown'],
	'stepping-stones': ['base', 'flooded', 'silted'],
	'heron-island': ['base', 'overgrown', 'flooded'],
	weir: ['base', 'collapsed'],
	'bridge-foot': ['base', 'garden', 'cairn'],
};

export const isTight = (roomId: RoomId, stateId: RoomStateId): boolean => TIGHT[roomId]?.includes(stateId) ?? false;

/** Rooms whose way through is a fight already, where no ambush comes on top of it. The other kinds still may. */
const OWN_FIGHT: ReadonlySet<RoomId> = new Set(['heron-island']);

export const hasOwnFight = (roomId: RoomId): boolean => OWN_FIGHT.has(roomId);

/** Whether this heir has rested in this room, by the save of magic/. */
export const restedAt = ({ generation, systems }: KingdomSave, roomId: RoomId): boolean =>
	(systems.magic as { rested?: Record<RoomId, number> } | undefined)?.rested?.[roomId] === generation;

/** Whether the doors of a room may slam: out in the wild, with nobody living there, no guardian, no tank and nothing being taught. */
export function mayAmbush(roomId: RoomId, stateId: RoomStateId): boolean {
	const room = ROOMS[roomId];
	const state = room?.states[stateId] ?? room?.states.base;
	if (!room || !state || (room.area !== 'forest' && room.area !== 'river')) return false;
	if (room.gentle || room.onboarding || state.npcs?.length) return false;
	// Breaking a seal and taking a stash hold the heir on their knees.
	if (Object.values(room.states).some((s) => s?.props.some((p) => p.kind === 'seal-stone' || p.kind === 'stash-chest'))) return false;
	return !Object.values(room.states).some((s) => s?.spawns.some((e) => e.kind === 'guardian' || e.kind === 'tank'));
}

/** How many such rooms this heir walks into before it may spring. */
export function roomsBefore(seed: number, generation: number): number {
	const [least, most] = generation > 1 ? SURPRISE.rooms : SURPRISE.firstRooms;
	return new Rng(seed).fork(`surprise:${generation}`).int(least, most);
}

/** How often each kind comes, by weight. */
const WEIGHTS: readonly [SurpriseKind, number][] = [
	['ambush', 2],
	['traveller', 1],
	['runaway', 1],
];

/** Lives without a kind after which it is that kind's turn, so a family meets them all. */
const OVERDUE = 4;

/**
 * The surprise this heir's life holds: never what the family met last, and no traveller for the first heir, who has nobody
 * to tell them how it ends, or while the last one still waits with a purse (`owed`): there is only ever one to remember.
 */
export function pickSurprise(seed: number, generation: number, last: SurpriseKind | null, met: SurprisesSlice['met'] = {}, owed = false): SurpriseKind {
	const open = WEIGHTS.filter(([kind]) => kind !== last && (kind !== 'traveller' || (generation > 1 && !owed)));
	const without = (kind: SurpriseKind) => generation - (met[kind] ?? 0);
	const due = open.map(([kind]) => kind).filter((kind) => without(kind) > OVERDUE);
	if (due.length) return due.reduce((a, b) => (without(b) > without(a) ? b : a));
	let roll = new Rng(seed).fork(`surprise-kind:${generation}`).next() * open.reduce((sum, [, w]) => sum + w, 0);
	return (open.find(([, w]) => (roll -= w) < 0) ?? open[0]!)[0];
}

import type { SurpriseKind } from '@core/events';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS, arrival } from '../world/rooms';
import { floorSpots, type Spot } from '../world/rooms/danger';
import type { RoomDef } from '../world/rooms';

export const SURPRISE = {
	/** Rooms that could hold it, walked into before it may spring, picked in this range for each heir. */
	rooms: [1, 4],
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
	near: 4,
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
}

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
	return new Rng(seed).fork(`surprise:${generation}`).int(SURPRISE.rooms[0], SURPRISE.rooms[1]);
}

/** How often each kind comes, by weight. */
const WEIGHTS: readonly [SurpriseKind, number][] = [
	['ambush', 2],
	['traveller', 1],
	['runaway', 1],
];

/** Lives without a kind after which it is that kind's turn, so a family meets them all. */
const OVERDUE = 4;

/** The surprise this heir's life holds: never what the family met last, and no traveller for the first heir, who has nobody to tell them how it ends. */
export function pickSurprise(seed: number, generation: number, last: SurpriseKind | null, met: SurprisesSlice['met'] = {}): SurpriseKind {
	const open = WEIGHTS.filter(([kind]) => kind !== last && (generation > 1 || kind !== 'traveller'));
	const without = (kind: SurpriseKind) => generation - (met[kind] ?? 0);
	const due = open.map(([kind]) => kind).filter((kind) => without(kind) > OVERDUE);
	if (due.length) return due.reduce((a, b) => (without(b) > without(a) ? b : a));
	let roll = new Rng(seed).fork(`surprise-kind:${generation}`).next() * open.reduce((sum, [, w]) => sum + w, 0);
	return (open.find(([, w]) => (roll -= w) < 0) ?? open[0]!)[0];
}

/** Metres a sitting traveller keeps from doors and enemies, and from the face of what they lean on, which is at least this high; at most this far from the straight way between two doors, and this far from anything they could be mistaken for part of. */
const SEAT = { clear: 3, lean: 1, high: 0.5, seen: 6, apart: 3 } as const;
const BREAKABLE: ReadonlySet<string> = new Set(['pot', 'crate', 'barrel']);
const SOLID: ReadonlySet<string> = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);

/** Where a traveller sits in a room: on the camera's side of something solid, as near the ways through the room as there is, so nobody walks by unaware. Null where there is nothing to lean on. */
export function seatFor(room: RoomDef, stateId: RoomStateId): Spot | null {
	const state = room.states[stateId] ?? room.states.base;
	const doors = room.doors.map((d) => arrival(room, d));
	const to = (p: Spot) => (q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);
	/** Metres to all the ways out together: least in the middle of things, where whoever crosses the room passes. */
	const aside = (p: Spot) => doors.reduce((sum, d) => sum + to(p)(d), 0);
	const leans = (p: Spot) =>
		state.blocks.some((b) => {
			const off = p.z - b.z - b.d / 2;
			return SOLID.has(b.kind) && (b.h ?? 3) >= SEAT.high && Math.abs(p.x - b.x) <= b.w / 2 && off >= 0 && off <= SEAT.lean;
		});
	const pairs = doors.flatMap((a) => doors.map((b) => [a, b] as const));
	const seen = (p: Spot) =>
		pairs.some(([a, b]) => {
			const [dx, dz] = [b.x - a.x, b.z - a.z];
			const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
			return to(p)({ x: a.x + k * dx, z: a.z + k * dz }) <= SEAT.seen;
		});
	const useful = state.props.filter((q) => !BREAKABLE.has(q.kind));
	const spots = floorSpots(room, state).filter((p) => leans(p) && seen(p) && [...doors, ...state.spawns].every((q) => to(p)(q) >= SEAT.clear) && useful.every((q) => to(p)(q) >= SEAT.apart));
	return spots.reduce<Spot | null>((best, p) => (best && aside(best) <= aside(p) ? best : p), null);
}

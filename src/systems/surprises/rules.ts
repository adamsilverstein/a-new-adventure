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
];

/** The surprise this heir's life holds: never what the family met last, and no traveller for the first heir, who has nobody to tell them how it ends. */
export function pickSurprise(seed: number, generation: number, last: SurpriseKind | null): SurpriseKind {
	const open = WEIGHTS.filter(([kind]) => kind !== last && (generation > 1 || kind !== 'traveller'));
	// The first heir of a family that has somehow only met an ambush still gets one.
	if (!open.length) return 'ambush';
	let roll = new Rng(seed).fork(`surprise-kind:${generation}`).next() * open.reduce((sum, [, w]) => sum + w, 0);
	return (open.find(([, w]) => (roll -= w) < 0) ?? open[0]!)[0];
}

/** Metres a sitting traveller keeps from doors and enemies, and from the face of what they lean on. */
const SEAT = { clear: 3, lean: 1 } as const;

/** Where a traveller sits in a room: on the camera's side of something solid, as far from any fight as there is. Null where there is nothing to lean on. */
export function seatFor(room: RoomDef, stateId: RoomStateId): Spot | null {
	const state = room.states[stateId] ?? room.states.base;
	const threats = [...room.doors.map((d) => arrival(room, d)), ...state.spawns];
	const gap = (p: Spot) => Math.min(...threats.map((q) => Math.hypot(p.x - q.x, p.z - q.z)));
	const leans = (p: Spot) =>
		state.blocks.some((b) => {
			const off = p.z - b.z - b.d / 2;
			return b.kind !== 'water' && Math.abs(p.x - b.x) <= b.w / 2 && off >= 0 && off <= SEAT.lean;
		});
	let best: Spot | null = null;
	let far: number = SEAT.clear;
	for (const p of floorSpots(room, state)) {
		if (!leans(p)) continue;
		const d = gap(p);
		if (d >= far && (!best || d > far)) [best, far] = [p, d];
	}
	return best;
}

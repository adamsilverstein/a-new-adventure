import type { SurpriseKind } from '@core/events';
import { Rng } from '@core/rng';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS } from '../world/rooms';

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

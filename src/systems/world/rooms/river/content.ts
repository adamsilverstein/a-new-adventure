import type { RoomStateId } from '@core/types';
import type { PropDef } from '../types';

/** A narrator line on entering a river room in one state. story/ turns each into a `place` storylet. */
export interface PlaceLine {
	state: RoomStateId;
	/** `story.place.<room>.<state>`, with a suffix for a second line. */
	key: string;
	text: string;
	/** Fires only for the heir who first sees the change (`hereChangedNow`); otherwise on a later visit. */
	changedNow?: boolean;
}

/**
 * What a river room's changed states add outside its RoomDef, kept in the room's own file so
 * each room team edits only its files: detour prizes (merged into prizes.ts), heir's-note lines
 * (generation/'s notes) and place lines (story/'s places).
 */
export interface RiverRoomContent {
	prizes?: Record<RoomStateId, PropDef[]>;
	/** `note.change.<room>.<state>[.<deed>]` to text. */
	notes?: Record<string, string>;
	places?: PlaceLine[];
}

/** Coins in a river detour prize: a little over a forest chest, as deeper rooms pay. */
export const RIVER_PRIZE = 15;

export const prize = (id: string, x: number, z: number, loot = RIVER_PRIZE): PropDef => ({ id: `prize-${id}`, kind: 'chest', x, z, loot, prize: true });

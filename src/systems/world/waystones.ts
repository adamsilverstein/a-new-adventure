import type { KingdomSave } from '@core/kingdom';
import type { RoomId } from '@core/types';

/** One end of a waystone pair. world/ builds it, lights it and moves the heir between the two. */
export interface WaystoneDef {
	id: string;
	roomId: RoomId;
	x: number;
	z: number;
	/** The waystone it travels to. */
	to: string;
	/** Breaking this seal lights the pair (D35). */
	sealId: string;
	/** Where the heir stands after travelling here: in front of the stone, clear of it. */
	arrive: { x: number; z: number };
}

/**
 * The M3a pair (D35): the village square to the seal-stone, lit by breaking the
 * forest seal. Kept here rather than in the room files so the rooms stay with
 * their teams; M3b grows this into the network. The village stone stands by the
 * doorstep, in view from where every run starts (#334): far enough east of the
 * bank that their prompts don't overlap and the heir can walk between them, and
 * near enough the heir that the caption pointing at it sits below it (#517).
 */
export const WAYSTONES: Record<string, WaystoneDef> = {
	'village-square': { id: 'village-square', roomId: 'village', x: -3.3, z: -2.3, to: 'seal-stone', sealId: 'seal-stone', arrive: { x: -3.3, z: -0.8 } },
	// South-west of the aisle near the way in, well away from the seal.
	'seal-stone': { id: 'seal-stone', roomId: 'seal-stone', x: -4.6, z: 3.2, to: 'village-square', sealId: 'seal-stone', arrive: { x: -3.3, z: 3.2 } },
};

/** Waystones standing in a room. */
export function waystonesIn(roomId: RoomId): WaystoneDef[] {
	return Object.values(WAYSTONES).filter((w) => w.roomId === roomId);
}

export function isLit(save: KingdomSave, id: string): boolean {
	return save.waystones[id]?.lit === true;
}

/** Waystones whose seal is broken but which aren't lit yet: a seal broken before M3a, or this moment. */
export function dueToLight(save: KingdomSave): WaystoneDef[] {
	return Object.values(WAYSTONES).filter((w) => save.seals[w.sealId]?.broken === true && !isLit(save, w.id));
}

/** Whether the heir may travel from `from` to `to` now: a real pair, both ends lit. */
export function canTravel(save: KingdomSave, from: string, to: string): boolean {
	const a = WAYSTONES[from];
	return a !== undefined && a.to === to && WAYSTONES[to] !== undefined && isLit(save, from) && isLit(save, to);
}

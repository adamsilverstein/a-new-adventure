import type { KingdomSave } from '@core/kingdom';
import type { RoomId } from '@core/types';

/** One end of a waystone pair. world/ builds it, lights it and moves the heir between the two. */
export interface WaystoneDef {
	id: string;
	roomId: RoomId;
	x: number;
	z: number;
	/** The waystones it may travel to, the best first: it takes the heir to the first that is lit. */
	to: readonly string[];
	/** Where the heir stands after travelling here: in front of the stone, clear of it. */
	arrive: { x: number; z: number };
}

/**
 * The village stone and the two places it leads: the mushroom ring once any heir has reached the
 * stag (#802), so the family doesn't walk the whole forest every life, and the seal-stone from the
 * moment the forest seal breaks (D35). Kept here rather than in the room files so the rooms stay with
 * their teams; M3b grows this into the network. The village stone stands by the
 * doorstep, in view from where every run starts (#334): far enough east of the
 * bank that their prompts don't overlap and the heir can walk between them, and
 * near enough the heir that the caption pointing at it sits below it (#517).
 */
export const WAYSTONES: Record<string, WaystoneDef> = {
	'village-square': { id: 'village-square', roomId: 'village', x: -3.3, z: -2.3, to: ['seal-stone', 'mushroom-ring'], arrive: { x: -3.3, z: -0.8 } },
	// South-west of the aisle near the way in, well away from the seal.
	'seal-stone': { id: 'seal-stone', roomId: 'seal-stone', x: -4.6, z: 3.2, to: ['village-square'], arrive: { x: -3.3, z: 3.2 } },
	// By the way in, with the shrine in view and the ring between the heir and whoever stands beyond it.
	'mushroom-ring': { id: 'mushroom-ring', roomId: 'mushroom-ring', x: -7, z: 4.6, to: ['village-square'], arrive: { x: -6.6, z: 6.2 } },
};

/** The seal that opens the river, and the room the forest's guardian keeps. */
const FOREST_SEAL = 'seal-stone';
export const STAG_ROOM = 'guardian-glade';

/** Waystones standing in a room. */
export function waystonesIn(roomId: RoomId): WaystoneDef[] {
	return Object.values(WAYSTONES).filter((w) => w.roomId === roomId);
}

export function isLit(save: KingdomSave, id: string): boolean {
	return save.waystones[id]?.lit === true;
}

/** The heir who woke a waystone, by generation, or null while it sleeps. */
function wokenIn(save: KingdomSave, id: string): number | null {
	const seal = save.seals[FOREST_SEAL];
	const glade = save.rooms[STAG_ROOM];
	const broke = seal?.broken ? (seal.generation ?? save.generation) : null;
	const reached = glade?.visited ? (glade.firstVisitedIn ?? 1) : null;
	if (id === 'seal-stone') return broke;
	if (id === 'mushroom-ring') return reached;
	return reached ?? broke;
}

/** Waystones that should be lit and aren't yet, and who woke them: this moment's, or an older save's. */
export function dueToLight(save: KingdomSave): { stone: WaystoneDef; generation: number }[] {
	return Object.values(WAYSTONES).flatMap((stone) => {
		const generation = isLit(save, stone.id) ? null : wokenIn(save, stone.id);
		return generation === null ? [] : [{ stone, generation }];
	});
}

/** Where a waystone takes the heir now, or null while it leads nowhere. */
export function leadsTo(save: KingdomSave, from: string): string | null {
	if (!isLit(save, from)) return null;
	return WAYSTONES[from]?.to.find((id) => isLit(save, id)) ?? null;
}

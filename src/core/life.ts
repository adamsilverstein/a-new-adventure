import type { KingdomStore } from './kingdom';
import type { RoomId } from './types';

/** Where an heir came into a room: by a door, or at a spot when a waystone or a boat brought them. */
export interface Place {
	roomId: RoomId;
	doorId: string | null;
	x: number;
	z: number;
}

/**
 * What the living heir has been through that their run alone would forget, so a closed tab comes back to it (#830).
 * Kept up to date in memory and written with every save, so what one save holds always fits together.
 */
export interface LifeSoFar {
	generation: number;
	/** Hearts left. Written by combat/, which saves at every hit and heal. Null until the heir sets out. */
	hearts: number | null;
	/** Where a closed tab comes back to: the last room entered, or the one before it in a guardian's fight or an ambush. Written by generation/. */
	at: Place | null;
	/** Every room this heir has walked into. Written by generation/. */
	visited: RoomId[];
	/** `roomId:spawnId` of each enemy beaten, without an ambush's own. Written by enemies/. */
	beaten: string[];
	/** Ids of what they smashed. Written by generation/. */
	smashed: string[];
	/** Their card has been read, or there was none: a tab closed on it shows it again. Written by generation/. */
	begun: boolean;
	/** They have been far enough from home for the village to heal them again. Written by combat/. */
	out: boolean;
}

export const newLife = (generation: number): LifeSoFar => ({ generation, hearts: null, at: null, visited: [], beaten: [], smashed: [], begun: false, out: false });

const SLICE = 'life';
const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

function readPlace(raw: unknown): Place | null {
	const { roomId, doorId, x, z } = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	if (typeof roomId !== 'string' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
	return { roomId, doorId: typeof doorId === 'string' ? doorId : null, x: x as number, z: z as number };
}

/** The living heir's record: a new one if the save has none, or only an earlier heir's. */
export function lifeOf(kingdom: Pick<KingdomStore, 'get' | 'slice'>): LifeSoFar {
	const { generation } = kingdom.get();
	const life = kingdom.slice<LifeSoFar>(SLICE, () => newLife(generation));
	if (life.generation !== generation) Object.assign(life, newLife(generation));
	return life;
}

/** Begin the living heir's record again: they set out from the village. */
export function forgetLife(kingdom: Pick<KingdomStore, 'get' | 'slice'>): void {
	Object.assign(lifeOf(kingdom), newLife(kingdom.get().generation));
}

/** Once, as the page loads: a hand-edited save can hold anything. */
export function mendLife(kingdom: Pick<KingdomStore, 'get' | 'slice'>): void {
	const life = lifeOf(kingdom);
	const { hearts } = life;
	Object.assign(life, {
		hearts: typeof hearts === 'number' && Number.isFinite(hearts) && hearts > 0 ? hearts : null,
		at: readPlace(life.at),
		visited: strings(life.visited),
		beaten: strings(life.beaten),
		smashed: strings(life.smashed),
		begun: life.begun === true,
		out: life.out === true,
	});
}

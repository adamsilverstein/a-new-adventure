import type { RoomId } from '@core/types';
import type { BlockDef } from './types';

/** One end of Minnow's boat (#724), drawn up on the bank. It takes the heir past the stepping stones and heron island. */
export interface BoatEnd {
	block: BlockDef & { id: string };
	to: RoomId;
	/** Where the heir stands after rowing here. */
	arrive: { x: number; z: number };
	/** Metres it moves over the water before the picture goes dark. */
	row: { x: number; z: number };
}

/** The boat's block, whichever end it lies at. */
export const BOAT_ID = 'fisher-boat';

const boat = (x: number, z: number): BoatEnd['block'] => ({ id: BOAT_ID, kind: 'rubble', x, z, w: 1.2, d: 2.6, h: 0.5 });

export const BOAT: Readonly<Record<RoomId, BoatEnd>> = {
	'willow-gate': { block: boat(1.6, -3.3), to: 'fishers-hut', arrive: { x: -1.8, z: -0.6 }, row: { x: 2, z: -2.8 } },
	'fishers-hut': { block: boat(1.6, 2.6), to: 'willow-gate', arrive: { x: 1.8, z: 5 }, row: { x: -1.2, z: -1.4 } },
};

/** The rooms it passes by. */
export const ROWED_PAST: readonly RoomId[] = ['stepping-stones', 'heron-island'];

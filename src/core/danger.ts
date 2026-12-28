import type { KingdomSave } from './kingdom';

/**
 * How dangerous the kingdom has grown (#569). In core because enemies/, story/ and telemetry/
 * all read it and can't import each other.
 */
export const DANGER = {
	/** The cap. */
	max: 3,
	/** Points a broken seal and a major item are worth, and points per level. */
	sealPoints: 2,
	itemPoints: 1,
	pointsPerLevel: 2,
	/**
	 * Finds that change how an heir fights. The founder's gauntlets are left out: the second heir
	 * gets them for the first one's death, and deaths must never make the game harder.
	 */
	majorItems: ['ember-charm', 'ancestor-blade', 'kingfisher-feather', 'bridge-iron'],
} as const;

/** Start of the spawn id of every enemy danger adds (`rooms/danger.ts`). */
export const ADDED_ID = 'danger-';

/** Whether an enemy id (`room:spawn`, or `room:spawn.n` for a critter) is one danger added, not one the room was authored with. */
export function isAdded(enemyId: string): boolean {
	return enemyId.includes(`:${ADDED_ID}`);
}

/** Start of the spawn id of everyone an ambush brings (#588). They count as added too. */
export const WAVE_ID = `${ADDED_ID}wave-`;

/**
 * The spawn id of an ambusher that felled an heir and stayed in the room with their cape (#715). Not one of a wave's:
 * the next ambush there would bring the same id again, and count this one as its own.
 */
export const STAYED_ID = `${ADDED_ID}stayed`;

/** Whether an enemy id is one an ambush brought. */
export function isAmbusher(enemyId: string): boolean {
	return enemyId.includes(`:${WAVE_ID}`);
}

/** The danger level, 0 to `DANGER.max`, worked out from the save. */
export function dangerLevel(save: Readonly<Pick<KingdomSave, 'seals' | 'items'>>): number {
	const seals = Object.values(save.seals).filter((s) => s.broken).length;
	const items = DANGER.majorItems.filter((id) => save.items.includes(id)).length;
	return Math.min(DANGER.max, Math.floor((seals * DANGER.sealPoints + items * DANGER.itemPoints) / DANGER.pointsPerLevel));
}

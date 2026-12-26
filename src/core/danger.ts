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

/** The danger level, 0 to `DANGER.max`, worked out from the save. */
export function dangerLevel(save: Readonly<Pick<KingdomSave, 'seals' | 'items'>>): number {
	const seals = Object.values(save.seals).filter((s) => s.broken).length;
	const items = DANGER.majorItems.filter((id) => save.items.includes(id)).length;
	return Math.min(DANGER.max, Math.floor((seals * DANGER.sealPoints + items * DANGER.itemPoints) / DANGER.pointsPerLevel));
}

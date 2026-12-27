import { STAYED_ID, isAmbusher } from '@core/danger';
import type { Grudge, KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomArea, RoomId } from '@core/types';

/** The kinds that keep an heir's cape: the ones with a back to wear it on. */
type Thief = Grudge['kind'];
const isThief = (kind: string | undefined): kind is Thief => kind === 'rusher' || kind === 'caster';

/** What people call the one that did it, by its kind and where it lives. No heir or villager has one of these. */
export const THIEF_NAMES: Record<Thief, Record<Exclude<RoomArea, 'village'>, readonly string[]>> = {
	rusher: {
		forest: ['Bramblejaw', 'Mosshorn', 'Oakbreaker', 'Thornback', 'Rootgnaw', 'Barkhide'],
		river: ['Reedhorn', 'Mudmane', 'Siltjaw', 'Fordbreaker', 'Weirtusk', 'Bogback'],
		castle: ['Gatebreaker', 'Stonehorn', 'Ironhide', 'Rubblejaw', 'Moatback', 'Cragtusk'],
	},
	caster: {
		forest: ['Emberhood', 'Ashwhisper', 'Cinderveil', 'Nightbark', 'Sparrowbane', 'Smokethorn'],
		river: ['Mistcowl', 'Marshlight', 'Fogmantle', 'Lanternreed', 'Drownwick', 'Heronshade'],
		castle: ['Candlewane', 'Sootcowl', 'Hollowmantle', 'Torchgrave', 'Duskrobe', 'Palewick'],
	},
};

/** A name not in `used`. Once every one that suits has been, they come round again. */
export function thiefName(kind: Thief, area: RoomArea, seed: number, used: readonly string[]): string {
	const pool = THIEF_NAMES[kind][area === 'village' ? 'forest' : area];
	const times = (name: string) => used.filter((u) => u === name).length;
	const fewest = Math.min(...pool.map(times));
	return new Rng(seed).fork(`grudge:${kind}:${area}`).shuffle([...pool]).find((name) => times(name) === fewest)!;
}

/** The enemy behind a blow: a bolt's id is its caster's, a `#` and a number. */
export const killerId = (sourceId: string): string => sourceId.split('#')[0]!;

export interface Felling {
	roomId: RoomId;
	area: RoomArea | undefined;
	sourceId: string;
	/** The killer's kind, or undefined when it is no enemy or is gone already. */
	kind: string | undefined;
	/** Who wears the cape instead, when the killer stands where no heir can walk (#725). */
	wearer?: Pick<Grudge, 'kind' | 'spawnId'> | null;
}

/**
 * The grudge after an heir falls. A rusher or a caster takes their cape, and any older grudge is over. The one that
 * already has a cape gives up both and is nobody again, so a family stuck at one enemy gets everything back.
 * Any other death leaves the grudge as it was. The village has none.
 * An ambusher stays in the room under an id of its own (#715), as nobody of its kind may live there. A small rusher
 * from an ambush counts too, and has grown to a full one when the next heir meets it: early ambushes are mostly those.
 */
export function grudgeAfter(save: Pick<KingdomSave, 'grudge' | 'seed' | 'generation' | 'heir'>, felling: Felling, usedNames: readonly string[]): Grudge | null {
	const { roomId, area, sourceId } = felling;
	const id = killerId(sourceId);
	const ambusher = isAmbusher(id);
	const kind = ambusher && felling.kind === 'weak-rusher' ? 'rusher' : felling.kind;
	const old = save.grudge ?? null;
	if (!area || area === 'village' || !isThief(kind)) return old;
	const spawnId = id.startsWith(`${roomId}:`) ? id.slice(roomId.length + 1) : id;
	if (old && old.roomId === roomId && old.spawnId === spawnId) return null;
	const wearer = felling.wearer ?? { kind, spawnId: ambusher ? STAYED_ID : spawnId };
	return { name: thiefName(wearer.kind, area, save.seed, usedNames), ...wearer, roomId, heirName: save.heir.name, generation: save.generation, relicId: null };
}

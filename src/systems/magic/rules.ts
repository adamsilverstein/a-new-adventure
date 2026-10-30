import type { GenerationRecord, ItemFind } from '@core/kingdom';
import { Rng } from '@core/rng';
import { noMods, type HeirMods, type SpellMods } from '@core/types';

/** Numeric HeirMods fields an item can raise. Multipliers list only the part above 1. */
export type Bonus = 'attackDamage' | 'smashRadius' | 'smashDamage' | 'dashDistance' | 'magnetRadius' | 'maxHearts';

export interface ItemDef {
	id: string;
	/** What one copy adds. Later copies add less (see `stacked`). */
	bonus: Partial<Record<Bonus, number>>;
	/** One copy's spell. Extra copies stack its damage and radius; the cooldown stays. */
	spell?: SpellMods;
	/** Shows on the heir (the blade's glow). */
	glow?: boolean;
	/** The mushroom-ring shrine can offer it. */
	shrine?: boolean;
}

/** The k-th copy adds base x DECAY^(k-1). */
export const DECAY = 0.6;
/** Where the stacked total tends: 1 / (1 - DECAY) copies' worth. */
export const STACK_LIMIT = 1 / (1 - DECAY);

/** The M2 items (14-m2-brief.md). Ids are data: rename or retune here, not in types. */
export const CATALOGUE: readonly ItemDef[] = [
	// Same numbers as player/'s old hard-coded check: 1.5x finisher radius, +1 damage.
	{ id: 'founders-gauntlets', bonus: { smashRadius: 0.5, smashDamage: 1 } },
	{ id: 'ember-charm', bonus: {}, spell: { id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 }, shrine: true },
	{ id: 'fleet-feather', bonus: { dashDistance: 0.25 }, shrine: true },
	{ id: 'lodestone', bonus: { magnetRadius: 0.5 }, shrine: true },
	{ id: 'heartwood-acorn', bonus: { maxHearts: 0.5 }, shrine: true },
	{ id: 'ancestor-blade', bonus: { attackDamage: 1 }, glow: true },
];

const byId = new Map(CATALOGUE.map((item) => [item.id, item]));

export function itemDef(id: string): ItemDef | undefined {
	return byId.get(id);
}

export const SHRINE_POOL: readonly string[] = CATALOGUE.filter((item) => item.shrine).map((item) => item.id);

/** Total of `copies` copies of a bonus worth `base`: base x (1 + 0.6 + 0.36 + ...). Never reaches 2.5x base. */
export function stacked(base: number, copies: number): number {
	if (copies <= 0) return 0;
	return base * (1 - DECAY ** copies) * STACK_LIMIT;
}

/** Copies per item id, counted from the family's finds. */
export function stacksFrom(finds: readonly ItemFind[]): Record<string, number> {
	const stacks: Record<string, number> = {};
	for (const find of finds) stacks[find.itemId] = (stacks[find.itemId] ?? 0) + 1;
	return stacks;
}

/** Max hearts snap down to quarter hearts, so hud/ can draw them exactly; flooring keeps the 2.5x cap. */
const toQuarterHearts = (hearts: number): number => Math.floor(hearts * 4 + 1e-9) / 4;

/** Combined bonuses for the family's stacks. Unknown ids are ignored, so old saves survive a catalogue change. */
export function modsFor(stacks: Readonly<Record<string, number>>): HeirMods {
	const mods = noMods();
	for (const item of CATALOGUE) {
		const copies = stacks[item.id] ?? 0;
		if (copies <= 0) continue;
		for (const [key, base] of Object.entries(item.bonus) as [Bonus, number][]) mods[key] += stacked(base, copies);
		if (item.spell && !mods.spell) {
			mods.spell = {
				id: item.spell.id,
				damage: stacked(item.spell.damage, copies),
				radius: stacked(item.spell.radius, copies),
				cooldownMs: item.spell.cooldownMs,
			};
		}
		if (item.glow) mods.glow.push(item.id);
	}
	mods.maxHearts = toQuarterHearts(mods.maxHearts);
	return mods;
}

/**
 * The shrine's item for this generation: one the family has fewest copies of,
 * picked with a stream seeded by the kingdom seed and generation, so the same
 * family always gets the same offer.
 */
export function shrineOffer(seed: number, generation: number, stacks: Readonly<Record<string, number>>): string {
	const count = (id: string) => stacks[id] ?? 0;
	const fewest = Math.min(...SHRINE_POOL.map(count));
	const candidates = SHRINE_POOL.filter((id) => count(id) === fewest);
	return new Rng(seed).fork(`shrine:${generation}`).pick(candidates);
}

/**
 * Finds for owned items that have none. M1 saves hold the founder's gauntlets in
 * `items` with no finds; without one they would stack 0 and lose the heavy smash.
 */
export function backfillFinds(save: {
	items: readonly string[];
	finds: readonly ItemFind[];
	history: readonly GenerationRecord[];
	heir: { name: string; generation: number };
}): ItemFind[] {
	const found = new Set(save.finds.map((find) => find.itemId));
	const founder = save.history.find((record) => record.generation === 1)?.heirName ?? (save.heir.generation === 1 ? save.heir.name : '');
	return save.items
		.filter((id) => !found.has(id))
		.map((itemId) => ({ itemId, generation: 1, heirName: founder, roomId: null, source: 'inherited-chest' }));
}

/**
 * Whether a grant adds a copy. The inherited chest hands down the same heirloom
 * every generation, so once the family has it, reopening adds nothing.
 */
export function addsCopy(itemId: string, source: ItemFind['source'], finds: readonly ItemFind[]): boolean {
	return source !== 'inherited-chest' || !finds.some((find) => find.itemId === itemId);
}

/** Room chests (`<roomId>:<propId>`, the ids #53 places) that hold an item the first time the family opens them. */
export const CHEST_ITEMS: Readonly<Record<string, string>> = {
	'ember-hollow:ember-chest': 'ember-charm',
};

/** The item chest `chestId` in `roomId` grants, or null. Once per family: later copies come from the shrine. */
export function chestItem(roomId: string, chestId: string, stacks: Readonly<Record<string, number>>): string | null {
	const itemId = CHEST_ITEMS[`${roomId}:${chestId}`];
	return itemId && !(stacks[itemId] ?? 0) ? itemId : null;
}

import type { GenerationRecord, ItemFind } from '@core/kingdom';
import { Rng } from '@core/rng';
import { noMods, type HeirMods, type SpellMods } from '@core/types';

/** Numeric HeirMods fields an item can raise. Multipliers list only the part above 1. */
export type Bonus =
	| 'attackDamage'
	| 'smashRadius'
	| 'smashDamage'
	| 'dashDistance'
	| 'magnetRadius'
	| 'maxHearts'
	| 'dashCharges'
	| 'deflectWindowMs'
	| 'relicBonus'
	| 'revealRadius'
	| 'healOnClear';

/** Which shrine offers an item: mushroom-ring's (forest) or heron-island's (river). */
export type ShrinePool = 'forest' | 'river';

export interface ItemDef {
	id: string;
	/** What one copy adds. Later copies add less (see `stacked`). */
	bonus: Partial<Record<Bonus, number>>;
	/** One copy's spell. Extra copies stack its damage and radius; the cooldown stays. */
	spell?: SpellMods;
	/** Shows on the heir (the blade's glow). */
	glow?: boolean;
	/** Extra targets one copy lets the active spell skip on to. Stacked copies floor to whole skips. */
	bounces?: number;
	/** The shrine pool it belongs to. */
	shrine?: ShrinePool;
	/** An item it does nothing without; shrines skip it until the family has that item. */
	needs?: string;
}

/** The k-th copy adds base x DECAY^(k-1). */
export const DECAY = 0.6;
/** Where the stacked total tends: 1 / (1 - DECAY) copies' worth. */
export const STACK_LIMIT = 1 / (1 - DECAY);

/** The M2 (14-m2-brief.md) and M3a (15-m3-brief.md) items. Ids are data: rename or retune here, not in types. */
export const CATALOGUE: readonly ItemDef[] = [
	// Same numbers as player/'s old hard-coded check: 1.5x finisher radius, +1 damage.
	{ id: 'founders-gauntlets', bonus: { smashRadius: 0.5, smashDamage: 1 } },
	{ id: 'ember-charm', bonus: {}, spell: { id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 }, shrine: 'forest' },
	{ id: 'fleet-feather', bonus: { dashDistance: 0.25 }, shrine: 'forest' },
	{ id: 'lodestone', bonus: { magnetRadius: 0.5 }, shrine: 'forest' },
	{ id: 'heartwood-acorn', bonus: { maxHearts: 0.5 }, shrine: 'forest' },
	{ id: 'ancestor-blade', bonus: { attackDamage: 1 }, glow: true },
	// M3a, the river.
	{ id: 'kingfisher-feather', bonus: { dashCharges: 1 } },
	{ id: 'skipping-stone', bonus: {}, bounces: 1, shrine: 'river', needs: 'ember-charm' },
	{ id: 'reed-whistle', bonus: { deflectWindowMs: 60 }, shrine: 'river' },
	{ id: 'willow-band', bonus: { healOnClear: 0.25 }, shrine: 'river' },
	{ id: 'ferrymans-coin', bonus: { relicBonus: 0.25 } },
	{ id: 'lantern-moth', bonus: { revealRadius: 6 } },
	// The heavier knockback the brief mentions has no HeirMods field; player/ can key it off smashDamage (#280).
	{ id: 'bridge-iron', bonus: { smashDamage: 1 } },
];

const byId = new Map(CATALOGUE.map((item) => [item.id, item]));

export function itemDef(id: string): ItemDef | undefined {
	return byId.get(id);
}

const pool = (name: ShrinePool): readonly string[] => CATALOGUE.filter((item) => item.shrine === name).map((item) => item.id);

/** mushroom-ring's items. */
export const SHRINE_POOL: readonly string[] = pool('forest');
/** heron-island's own items, offered ahead of the forest pool. */
export const RIVER_SHRINE_POOL: readonly string[] = pool('river');

/** The pool a shrine in a room of `area` draws from. Only the river has its own. */
export function shrinePoolFor(area: string | undefined): ShrinePool {
	return area === 'river' ? 'river' : 'forest';
}

/** Total of `copies` copies of a bonus worth `base`: base x (1 + 0.6 + 0.36 + ...). Never reaches 2.5x base. */
export function stacked(base: number, copies: number): number {
	if (copies <= 0) return 0;
	// Copies' worth first, so one copy is exactly base (no float noise on 6 m).
	return base * ((1 - DECAY ** copies) / (1 - DECAY));
}

/** Copies per item id, counted from the family's finds. */
export function stacksFrom(finds: readonly ItemFind[]): Record<string, number> {
	const stacks: Record<string, number> = {};
	for (const find of finds) stacks[find.itemId] = (stacks[find.itemId] ?? 0) + 1;
	return stacks;
}

/** Hearts snap down to quarter hearts, so hud/ can draw them exactly; flooring keeps the 2.5x cap. */
const toQuarterHearts = (hearts: number): number => Math.floor(hearts * 4 + 1e-9) / 4;

/** Base dashes before the cooldown (player/'s M2 dash). */
export const BASE_DASH_CHARGES = 1;
/** Recharge shortened per copy's worth of `dashCharges` past the first. */
export const DASH_RECHARGE_PER_EXTRA = 0.2;

/** Dashes before the cooldown: the kingfisher feather adds one, however many copies the family has. */
export function dashChargeCount(mods: Pick<HeirMods, 'dashCharges'>): number {
	return BASE_DASH_CHARGES + Math.min(1, Math.floor(mods.dashCharges + 1e-9));
}

/** Multiplier on the dash recharge: later feathers shorten it, down to 0.7 at the stacking limit. */
export function dashRechargeScale(mods: Pick<HeirMods, 'dashCharges'>): number {
	return 1 - DASH_RECHARGE_PER_EXTRA * Math.max(0, mods.dashCharges - 1);
}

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
	// Skips ride on whichever spell is active, so they fold in after it is chosen. No spell, no skips.
	let bounces = 0;
	for (const item of CATALOGUE) if (item.bounces) bounces += stacked(item.bounces, stacks[item.id] ?? 0);
	const skips = Math.floor(bounces + 1e-9);
	if (mods.spell && skips > 0) mods.spell.bounces = skips;
	mods.maxHearts = toQuarterHearts(mods.maxHearts);
	mods.healOnClear = toQuarterHearts(mods.healOnClear);
	return mods;
}

/**
 * A shrine's item for this generation: one the family has fewest copies of,
 * picked with a stream seeded by the kingdom seed and generation, so the same
 * family always gets the same offer. The river shrine draws on its own pool
 * and the forest's, and its own wins a tie, so it offers river items first.
 * Items whose `needs` the family lacks are left out.
 */
export function shrineOffer(seed: number, generation: number, stacks: Readonly<Record<string, number>>, shrine: ShrinePool = 'forest'): string {
	const count = (id: string) => stacks[id] ?? 0;
	const usable = (id: string) => {
		const needs = byId.get(id)?.needs;
		return !needs || count(needs) > 0;
	};
	const own = (shrine === 'river' ? RIVER_SHRINE_POOL : SHRINE_POOL).filter(usable);
	const all = shrine === 'river' ? [...own, ...SHRINE_POOL.filter(usable)] : own;
	const fewest = Math.min(...all.map(count));
	const ownFewest = own.filter((id) => count(id) === fewest);
	const candidates = ownFewest.length > 0 ? ownFewest : all.filter((id) => count(id) === fewest);
	const stream = shrine === 'forest' ? `shrine:${generation}` : `shrine:${shrine}:${generation}`;
	return new Rng(seed).fork(stream).pick(candidates);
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

/**
 * Room chests (`<roomId>:<propId>`) that hold an item the first time the family opens them.
 * The river ids are the ones set B's rooms (#268, #276) must place.
 */
export const CHEST_ITEMS: Readonly<Record<string, string>> = {
	'ember-hollow:ember-chest': 'ember-charm',
	'fishers-hut:kingfisher-chest': 'kingfisher-feather',
	'otter-holt:moth-chest': 'lantern-moth',
};

/** The item chest `chestId` in `roomId` grants, or null. Once per family: later copies come from the shrine. */
export function chestItem(roomId: string, chestId: string, stacks: Readonly<Record<string, number>>): string | null {
	const itemId = CHEST_ITEMS[`${roomId}:${chestId}`];
	return itemId && !(stacks[itemId] ?? 0) ? itemId : null;
}

/** Room states (`<roomId>:<stateId>`) whose people give the family an item the first time an heir enters. */
export const ROOM_GIFTS: Readonly<Record<string, string>> = {
	// The ferryman's thanks once the ferry runs again.
	'ferry-landing:cleared': 'ferrymans-coin',
};

/** The item entering `roomId` in `stateId` gifts, or null. Once per family. */
export function roomGift(roomId: string, stateId: string, stacks: Readonly<Record<string, number>>): string | null {
	const itemId = ROOM_GIFTS[`${roomId}:${stateId}`];
	return itemId && !(stacks[itemId] ?? 0) ? itemId : null;
}

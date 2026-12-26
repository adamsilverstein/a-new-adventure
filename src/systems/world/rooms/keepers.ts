import type { KingdomSave } from '@core/kingdom';

/** Which guardian keeps which seal: seal id (the seal-stone prop's id) to guardian id (its spawn's id). */
export const SEAL_KEEPERS: Record<string, string> = {
	'seal-stone': 'old-stag',
	'river-seal': 'troll',
};

/** Keepers nobody follows once slain. The stag's fawn takes up its glade instead. */
export const LEAVES_NO_HEIR: ReadonlySet<string> = new Set(['troll']);

/**
 * The guardian that still bars this seal to the present heir, or null: each generation settles it again
 * (spares, slays, pays or passes it), unless it is gone for good. guardian/ applies the same rule from its own
 * record (`keeperOutcome`), and its tests hold the two together.
 */
export function barringKeeper(save: Readonly<KingdomSave>, sealId: string): string | null {
	const keeper = SEAL_KEEPERS[sealId];
	if (!keeper) return null;
	const memory = save.guardians[keeper];
	if (memory?.deeds?.some((d) => d.generation === save.generation)) return null;
	return memory && memory.slain > 0 && LEAVES_NO_HEIR.has(keeper) ? null : keeper;
}

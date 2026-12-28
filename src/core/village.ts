import type { KingdomSave } from './kingdom';

/**
 * What the family's coins build in the village (#700), one project at a time and in this order.
 * `steps` are the coins given to it at which it looks better, the last one its price.
 */
export const VILLAGE_PROJECTS = [
	{ id: 'house', steps: [40, 95, 150] },
	{ id: 'lamps', steps: [200, 400, 600] },
] as const;

export type VillageProjectId = (typeof VILLAGE_PROJECTS)[number]['id'];

const price = (steps: readonly number[]): number => steps[steps.length - 1]!;

/** The project the next coins go to, how many it still needs, and null once all are done. */
export function nextProject(given: number): { id: VillageProjectId; needs: number } | null {
	let left = given;
	for (const { id, steps } of VILLAGE_PROJECTS) {
		if (left < price(steps)) return { id, needs: price(steps) - left };
		left -= price(steps);
	}
	return null;
}

/** How many of a project's steps are done, 0 to `steps.length`. */
export function projectStep(given: number, project: VillageProjectId): number {
	let left = given;
	for (const { id, steps } of VILLAGE_PROJECTS) {
		if (id === project) return steps.filter((s) => left >= s).length;
		left -= price(steps);
	}
	return 0;
}

/** An heir gives to one project, as often as it needs (#749). True once theirs is done: the next one waits for the next heir. */
export function gaveTheirs({ given, gaveTo, generation }: KingdomSave): boolean {
	return gaveTo?.generation === generation && nextProject(given ?? 0)?.id !== gaveTo.project;
}

/** What one press gives: all the bank holds, never more than the project standing unfinished needs. */
export function gift(save: KingdomSave): number {
	return gaveTheirs(save) ? 0 : Math.min(save.bank, nextProject(save.given ?? 0)?.needs ?? 0);
}

/** One press: from the bank to the village. Returns the coins given. */
export function give(save: KingdomSave): number {
	const amount = gift(save);
	if (amount <= 0) return 0;
	save.gaveTo = { project: nextProject(save.given ?? 0)!.id, generation: save.generation };
	save.bank -= amount;
	save.given = (save.given ?? 0) + amount;
	return amount;
}

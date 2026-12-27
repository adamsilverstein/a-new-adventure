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

/** One press: from the bank to the project standing unfinished, never more than it needs. Returns the coins given. */
export function give(save: KingdomSave): number {
	const next = nextProject(save.given ?? 0);
	const amount = Math.min(save.bank, next?.needs ?? 0);
	if (amount <= 0) return 0;
	save.bank -= amount;
	save.given = (save.given ?? 0) + amount;
	return amount;
}

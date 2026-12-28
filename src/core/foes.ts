/** How tall and how wide each guardian stands, by its form (the damageable's subkind). */
export const FOE_SIZE: Record<string, { height: number; half: number }> = {
	'old-stag': { height: 3.9, half: 1.4 },
	fawn: { height: 2.7, half: 0.9 },
	troll: { height: 3.6, half: 1.6 },
};

/**
 * String table. All player-facing text goes through `t()` from day one so
 * localisation is cheap later. Systems register their own keys with
 * `registerStrings()` in init rather than editing this file.
 */
const table = new Map<string, string>([
	['generation.card', 'Generation {generation}: {heir}'],
	['prompt.open', 'Open'],
	['prompt.bank', 'Bank coins'],
	['prompt.door', 'Enter'],
]);

/** Preposition by name key (`room.weir` -> `at`), for places you stand at or on rather than in. */
const prepositions = new Map<string, string>();

export function registerStrings(entries: Record<string, string>): void {
	for (const [key, value] of Object.entries(entries)) table.set(key, value);
}

/** Set the preposition each place's name takes ("at the weir", "on the ruined bridge"). Unset names take "in". */
export function registerPrepositions(entries: Record<string, string>): void {
	for (const [key, value] of Object.entries(entries)) prepositions.set(key, value);
}

/** The preposition for a place name as filled into a line, in any case; "in" if no name key matches it. */
export function prepositionFor(place: string): string {
	const want = place.toLowerCase();
	for (const [key, prep] of prepositions) if (table.get(key)?.toLowerCase() === want) return prep;
	return 'in';
}

/**
 * Look up `key` and fill `{name}` placeholders. Unknown keys return the key itself.
 * "in the {place}" takes the place's own preposition, so lines written once read
 * "fell at the bridge foot" and "fell in the well yard" alike.
 */
export function t(key: string, vars: Record<string, string | number> = {}): string {
	const template = (table.get(key) ?? key).replace(/\b([Ii])n (the|our|my) \{(\w+)\}/g, (whole, i: string, det: string, name: string) => {
		const value = vars[name];
		if (typeof value !== 'string') return whole;
		const prep = prepositionFor(value);
		// Keep a capital at the start of a line: "At the weir, ..."
		return `${i === 'I' ? prep.charAt(0).toUpperCase() + prep.slice(1) : prep} ${det} {${name}}`;
	});
	return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

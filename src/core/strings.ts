/**
 * String table. All player-facing text goes through `t()` from day one so
 * localisation is cheap later. Systems register their own keys with
 * `registerStrings()` in init rather than editing this file.
 */
const table = new Map<string, string>([
	['generation.card', 'Generation {generation}: {heir}'],
	['prompt.open', 'Open'],
	['prompt.bank', 'Bank coins'],
	['prompt.give.house', 'Give {coins} for repairs'],
	['prompt.give.lamps', 'Give {coins} for lamps'],
	['prompt.give.house.none', 'Banked coins mend the house'],
	['prompt.give.lamps.none', 'Banked coins light the river path'],
	['prompt.give.next', 'For the next heir'],
	['prompt.door', 'Enter'],
]);

/** Preposition by name key (`room.weir` -> `at`), for places you stand at or on rather than in. */
const prepositions = new Map<string, string>();

/** Name keys of places named without "the": "on Heron island", never "on the heron island". */
const noArticle = new Set<string>();

export function registerStrings(entries: Record<string, string>): void {
	for (const [key, value] of Object.entries(entries)) table.set(key, value);
}

/** Set the preposition each place's name takes ("at the weir", "on the ruined bridge"). Unset names take "in". */
export function registerPrepositions(entries: Record<string, string>): void {
	for (const [key, value] of Object.entries(entries)) prepositions.set(key, value);
}

/** Mark place names that take no article. t() then drops "the" before them and gives the name as registered. */
export function registerNoArticle(keys: readonly string[]): void {
	for (const key of keys) noArticle.add(key);
}

/** Every key and its unfilled line, for tests that check each line of a kind. */
export function stringTable(): ReadonlyMap<string, string> {
	return table;
}

/** The registered name of a place that takes no article, matched in any case; undefined for every other value. */
function properName(place: string): string | undefined {
	const want = place.toLowerCase();
	for (const key of noArticle) if (table.get(key)?.toLowerCase() === want) return table.get(key);
	return undefined;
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
 * "fell at the bridge foot" and "fell in the well yard" alike. "the {place}" then
 * loses its article for a place that takes none: "fell on Heron island" (#380).
 */
export function t(key: string, vars: Record<string, string | number> = {}): string {
	const swapped = (table.get(key) ?? key).replace(/\b([Ii])n (the|our|my) \{(\w+)\}/g, (whole, i: string, det: string, name: string) => {
		const value = vars[name];
		if (typeof value !== 'string') return whole;
		const prep = prepositionFor(value);
		// Keep a capital at the start of a line: "At the weir, ..."
		return `${i === 'I' ? prep.charAt(0).toUpperCase() + prep.slice(1) : prep} ${det} {${name}}`;
	});
	const template = noArticle.size
		? swapped.replace(/\b[Tt]he \{(\w+)\}/g, (whole, name: string) => {
				const value = vars[name];
				return (typeof value === 'string' && properName(value)) || whole;
			})
		: swapped;
	return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

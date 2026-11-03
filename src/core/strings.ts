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

export function registerStrings(entries: Record<string, string>): void {
	for (const [key, value] of Object.entries(entries)) table.set(key, value);
}

/** Look up `key` and fill `{name}` placeholders. Unknown keys return the key itself. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
	const template = table.get(key) ?? key;
	return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

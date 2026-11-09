/**
 * The mechanical rules of docs/STYLE-GUIDE.md, so they never reach a review.
 * Pure: content.test.ts runs it over story/'s lines, and scripts/review-sheet.ts
 * over every line on a batch's sheet (notes, items and tells included).
 */

export type LineKind = 'bark' | 'chronicle' | 'place' | 'note' | 'item-name' | 'item-find' | 'item-tree' | 'tell' | 'name' | 'prompt' | 'other';

export interface LintProblem {
	key: string;
	rule: string;
	message: string;
}

/** Which rules a string-table key falls under, from its prefix. */
export function kindOf(key: string): LineKind {
	const parts = key.split('.');
	if (parts[0] === 'story') {
		if (parts[1] === 'chronicle') return 'chronicle';
		if (parts[1] === 'place') return 'place';
		if (parts[1] === 'npc') return 'name';
		return 'bark';
	}
	if (parts[0] === 'note') return parts.at(-1) === 'author' ? 'name' : 'note';
	if (parts[0] === 'item') return parts.length === 2 ? 'item-name' : parts[2] === 'desc' ? 'item-find' : parts[2] === 'tree' ? 'item-tree' : 'other';
	if (parts[0] === 'tell') return 'tell';
	if (parts[0] === 'room' || parts[0] === 'guardian') return 'name';
	if (parts[0] === 'prompt') return 'prompt';
	return 'other';
}

/** Most words a line of each kind may have (a token counts as one). A bark aims for 15. */
export const MAX_WORDS: Record<LineKind, number> = {
	bark: 25,
	chronicle: 25,
	place: 25,
	note: 25,
	'item-name': 3,
	'item-find': 12,
	'item-tree': 15,
	tell: 5,
	name: 4,
	prompt: 4,
	other: Infinity,
};

/** Most characters before tokens are filled, so a bubble fits at 200% text. */
export const MAX_CHARS: Partial<Record<LineKind, number>> = { bark: 110, chronicle: 110, place: 110, note: 140 };

/** Kinds that are whole sentences and end with a full stop or question mark. */
const SENTENCES = new Set<LineKind>(['bark', 'chronicle', 'place', 'note', 'item-find', 'item-tree']);

/** Em and en dashes, ellipsis and curly quotes. Use ` - `, `...` and straight quotes. */
const BANNED_CHARS = /[–—…‘’“”]|--/;

/** Shipped M2 lines with an exclamation mark outside a child's line. New lines never join this list. */
export const EXCLAIM_GRANDFATHERED: ReadonlySet<string> = new Set(['story.elder.acorn', 'story.shopkeeper.coins', 'story.shopkeeper.shop', 'story.widow.gauntlets']);

/** Children (`child`, `fisher-child`) may exclaim; nobody else does. */
const mayExclaim = (key: string): boolean => /^story\.([\w-]+-)?child\./.test(key) || EXCLAIM_GRANDFATHERED.has(key);

/** American spellings the code and text don't use (British house style). */
const US_SPELLINGS = /\b(color\w*|honor\w*|favor\w*|neighbor\w*|armor\w*|gray|center\w*|theater|traveled|traveling|jewelry|practicing|practiced|mold\w*)\b/i;

/** Gore and words that read oddly to a player (#34: "relic" for a coin pouch). Heirs fall; they aren't killed. */
const AVOID = /\b(blood\w*|gore|gory|guts|corpse\w*|killed|murder\w*|relics?)\b/i;

/** Tokens that name more than one heir, and the place token only the last heir owns. */
const MULTI_HEIR = ['{heirLine}', '{deaths}'];
const LAST_PLACE = '{lastPlace}';

/** Words in a template, with each `{token}` as one word. */
export const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\w{]/.test(w)).length;

const sentencesOf = (text: string): string[] => text.split(/(?<=[.?!])\s+/);

/**
 * #34 F10: "First Jory, then Osric in the market street" read as if both fell
 * there. A line that names several heirs may name the last place only in a
 * sentence that also names `{lastHeir}`, or as "{heirLine}, who ... {lastPlace}",
 * where the clause belongs to the last name alone.
 */
export function multiHeirPlaceOk(text: string): boolean {
	if (!text.includes(LAST_PLACE) || !MULTI_HEIR.some((t) => text.includes(t))) return true;
	return sentencesOf(text)
		.filter((s) => s.includes(LAST_PLACE))
		.every((s) => s.includes('{lastHeir}') || /\{heirLine\}, who\b[^.?!]*\{lastPlace\}/.test(s));
}

const normalise = (text: string): string => text.toLowerCase().replace(/[^\w{}]+/g, ' ').trim();

/**
 * Check `strings` (key to template) against the guide's mechanical rules.
 * `tokens`, when given, is every placeholder the lines may use.
 */
export function lintLines(strings: Readonly<Record<string, string>>, tokens?: ReadonlySet<string>): LintProblem[] {
	const problems: LintProblem[] = [];
	const add = (key: string, rule: string, message: string) => problems.push({ key, rule, message });
	const seen = new Map<string, string>();
	for (const [key, text] of Object.entries(strings)) {
		const kind = kindOf(key);
		if (BANNED_CHARS.test(text)) add(key, 'banned-char', 'no em or en dashes, ellipsis characters or curly quotes');
		if (text.includes('!') && !mayExclaim(key)) add(key, 'exclaim', 'exclamation marks are for children\'s lines');
		if (/\s{2,}|^\s|\s$/.test(text)) add(key, 'spacing', 'double, leading or trailing space');
		const us = US_SPELLINGS.exec(text);
		if (us) add(key, 'spelling', `British spelling, not "${us[0]}"`);
		const avoid = AVOID.exec(text);
		if (avoid) add(key, 'avoid', `avoid "${avoid[0]}"`);
		const words = wordCount(text);
		if (words > MAX_WORDS[kind]) add(key, 'length', `${words} words; a ${kind} has at most ${MAX_WORDS[kind]}`);
		const chars = MAX_CHARS[kind];
		if (chars !== undefined && text.length > chars) add(key, 'length', `${text.length} characters; a ${kind} has at most ${chars}`);
		if (SENTENCES.has(kind) && !/[.?!]["']?$/.test(text)) add(key, 'punctuation', 'end a sentence with a full stop or question mark');
		const stray = text.replace(/\{\w+\}/g, '');
		if (/[{}]/.test(stray)) add(key, 'token', 'a brace that isn\'t a {token}');
		for (const m of text.matchAll(/\{(\w+)\}/g)) {
			const name = m[1]!;
			if (!/^[a-z][A-Za-z]*$/.test(name)) add(key, 'token', `{${name}} is not a camelCase token`);
			else if (tokens && !tokens.has(name)) add(key, 'token', `{${name}} is not a defined token`);
		}
		if (!multiHeirPlaceOk(text)) add(key, 'multi-heir', 'a line naming several heirs gives {lastPlace} to {lastHeir} alone (#34 F10)');
		const norm = normalise(text);
		const twin = seen.get(norm);
		if (twin && kind !== 'name' && kind !== 'prompt' && kind !== 'tell') add(key, 'duplicate', `same text as ${twin}`);
		else seen.set(norm, key);
	}
	return problems;
}

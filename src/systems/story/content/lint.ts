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

/** American spellings the code and text don't use (British house style). No leading `\b` on the first group, so "discolored" is caught too. */
const US_SPELLINGS = new RegExp(
	[
		'(color|honor|favor)\\w*',
		'\\b(harbor|rumor|labor|humor|valor|odor|vigor|splendor|endeavor|behavior|parlor|neighbor|armor)(s|ed|ing|ful|less|hood|y)?\\b',
		'\\b(gray|center\\w*|theater|traveled|traveling|traveler\\w*|jewelry|practicing|practiced|mold\\w*|ax|gotten|cozy|plow\\w*|smolder\\w*)\\b',
	].join('|'),
	'i',
);

/** -ize and -yze words; British text uses -ise and -yse. */
const IZE = /\b\w+(ize|izes|ized|izing|yze|yzes|yzed|yzing)\b/gi;
/** Words that are spelled -ize in British English too. */
const IZE_OK = /^(\w*siz(e|es|ed|ing)|priz(e|es|ed|ing)|seiz(e|es|ed|ing)|maize|baize)$/i;

/** Gore, and words that read oddly to a player (#34: "relic" for a coin pouch). Heirs fall; they don't die or get killed. */
const AVOID = /\b(blood\w*|gore|gory|guts|corpse\w*|killed|murder\w*|relics?|died|dies|dead|slew)\b/i;
/** Spare-or-slay words, only in lines about a guardian. */
const SLAY = /\b(slain|felled)\b/i;
const aboutGuardian = (key: string): boolean => /(guardian|troll|stag|fawn|slain|slay|spared|mercy)/.test(key);

/** Tokens that name an heir. All but `{lastHeir}` (and `{heir}`, who is alive) name someone other than the last to fall. */
const OTHER_HEIRS = ['heirLine', 'deaths', 'elderHeir', 'founder', 'stashHider'];
const LAST_PLACE = '{lastPlace}';

/**
 * Every token a story line may use: the facts story/facts.ts builds and the
 * ones triggers add. content.test.ts checks this covers buildFacts().
 */
export const STORY_TOKENS: ReadonlySet<string> = new Set([
	...['bank', 'changedElsewhere', 'changedOthers', 'changedPlace', 'changedRooms', 'changedThisGeneration', 'changedUnseen', 'deaths', 'elderCause', 'elderHeir', 'elderPlace', 'elderRoom'],
	...['finds', 'founder', 'generation', 'guardiansSlain', 'guardiansSpared', 'heir', 'heirLine', 'heirs', 'items', 'lastArea', 'lastCause', 'lastCoinsBanked', 'lastCoinsLost', 'lastFound'],
	...['lastHeir', 'lastPlace', 'lastRelicWaiting', 'lastRoom', 'lastRoomDeaths', 'lastRoomDeathsWord', 'pouch', 'relicCoins', 'relics', 'roomsVisited', 'runRooms', 'sealsBroken'],
	...['stashesHidden', 'stashesOpened', 'stashesWaiting', 'stashHider', 'stashPlace'],
	// The river (M3a): deaths in the last heir's area, and the river's turns.
	...['lastAreaDeaths', 'lastRiverTurn', 'riverTurn', 'riverTurnPlace', 'riverTurns'],
	// Who last paid, spared or slew a guardian (#278), and the moment in a guardian's fight a line answers (#282).
	...['trollPayer', 'trollSparer', 'trollSlayer', 'oldStagPayer', 'oldStagSparer', 'oldStagSlayer', 'moment', 'fightBy'],
	// How dangerous the kingdom has grown (#569).
	'boat', 'danger',
	// Added by triggers: room entry and talking.
	...['here', 'hereState', 'cameFrom', 'hereChangedNow', 'relicHere', 'pouchHere', 'hereIsLastRoom', 'npc', 'npcId'],
	// The troll's toll in coins: guardian/ provides it with the troll's memory (W2-04).
	'toll',
]);

const NO_TOKENS: ReadonlySet<string> = new Set();
const ROOM_TOKENS: ReadonlySet<string> = new Set(['room', 'name']);
/** `{others}` counts the rooms a river's turn moved beyond the one its line names (#359). Only heirNote's turn line fills it. */
const TURN_TOKENS: ReadonlySet<string> = new Set([...ROOM_TOKENS, 'others']);

/** The tokens a line of this kind (and, for a note, this key) may use; `undefined` for kinds the lint doesn't check. */
export function tokensFor(kind: LineKind, key = ''): ReadonlySet<string> | undefined {
	switch (kind) {
		case 'bark':
		case 'chronicle':
		case 'place':
			return STORY_TOKENS;
		case 'note':
			return key.startsWith('note.turn.') ? TURN_TOKENS : ROOM_TOKENS;
		case 'item-name':
		case 'item-find':
		case 'item-tree':
			return ROOM_TOKENS;
		case 'prompt':
			return new Set(['coins', 'toll']);
		case 'tell':
		case 'name':
			return NO_TOKENS;
		default:
			return undefined;
	}
}

/** Words in a template, with each `{token}` as one word. */
export const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\w{]/.test(w)).length;

const sentencesOf = (text: string): string[] => text.split(/(?<=[.?!])\s+/);

/**
 * #34 F10: "First Jory, then Osric in the market street" read as if both fell
 * there. A line that names another heir may name the last place only where it
 * plainly belongs to the last heir: `{lastHeir}` before `{lastPlace}` with no
 * other heir between them, or "{heirLine}, who fell ... {lastPlace}".
 */
export function multiHeirPlaceOk(text: string): boolean {
	if (!text.includes(LAST_PLACE) || !OTHER_HEIRS.some((t) => text.includes(`{${t}}`))) return true;
	const other = new RegExp(`\\{(${OTHER_HEIRS.join('|')})\\}`);
	return sentencesOf(text)
		.filter((s) => s.includes(LAST_PLACE))
		.every((s) => {
			if (/\{heirLine\}, who (fell|was lost)\b[^.?!]*\{lastPlace\}/.test(s)) return true;
			const at = s.indexOf(LAST_PLACE);
			const last = s.lastIndexOf('{lastHeir}', at);
			return last >= 0 && !other.test(s.slice(last, at));
		});
}

const normalise = (text: string): string => text.toLowerCase().replace(/[^\w{}]+/g, ' ').trim();

/**
 * Check `strings` (key to template) against the guide's mechanical rules.
 * Tokens are checked against `tokensFor()` the line's kind, or against
 * `tokens` for every line when given.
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
		for (const m of text.matchAll(IZE)) if (!IZE_OK.test(m[0])) add(key, 'spelling', `British spelling, not "${m[0]}"`);
		const avoid = AVOID.exec(text) ?? (aboutGuardian(key) ? null : SLAY.exec(text));
		if (avoid) add(key, 'avoid', `avoid "${avoid[0]}"`);
		if (kind === 'item-find' && /\d/.test(text)) add(key, 'digits', 'say what changes, not a number');
		if ((kind === 'tell' || kind === 'name') && /\.$/.test(text)) add(key, 'punctuation', 'no full stop on a tell or name');
		const words = wordCount(text);
		if (words > MAX_WORDS[kind]) add(key, 'length', `${words} words; a ${kind} has at most ${MAX_WORDS[kind]}`);
		const chars = MAX_CHARS[kind];
		if (chars !== undefined && text.length > chars) add(key, 'length', `${text.length} characters; a ${kind} has at most ${chars}`);
		if (SENTENCES.has(kind) && !/[.?!]["']?$/.test(text)) add(key, 'punctuation', 'end a sentence with a full stop or question mark');
		const stray = text.replace(/\{\w+\}/g, '');
		if (/[{}]/.test(stray)) add(key, 'token', 'a brace that isn\'t a {token}');
		const allowed = tokens ?? tokensFor(kind, key);
		for (const m of text.matchAll(/\{(\w+)\}/g)) {
			const name = m[1]!;
			if (!/^[a-z][A-Za-z]*$/.test(name)) add(key, 'token', `{${name}} is not a camelCase token`);
			else if (allowed && !allowed.has(name)) add(key, 'token', `{${name}} is not a token a ${kind} may use`);
		}
		if (!multiHeirPlaceOk(text)) add(key, 'multi-heir', 'a line naming several heirs gives {lastPlace} to {lastHeir} alone (#34 F10)');
		const norm = normalise(text);
		const twin = seen.get(norm);
		if (twin && kind !== 'name' && kind !== 'prompt' && kind !== 'tell') add(key, 'duplicate', `same text as ${twin}`);
		else seen.set(norm, key);
	}
	return problems;
}

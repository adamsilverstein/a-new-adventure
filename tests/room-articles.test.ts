import { readFileSync } from 'node:fs';
import { registerNoArticle, registerPrepositions, registerStrings, stringTable, t } from '@core/strings';
import { STRINGS as NOTE_STRINGS } from '../src/systems/generation/notes';
import { registerSettingsStrings } from '../src/systems/settings/strings';
import { STORY_STRINGS } from '../src/systems/story/content';
import { beforeAll, describe, expect, it } from 'vitest';
import { NAME_PREPOSITIONS, NO_ARTICLE_NAMES, NO_ARTICLE_ROOMS, RIVER_NAMES, ROOM_PREPOSITIONS, ROOMS } from '../src/systems/world/rooms';

/** Tokens a line fills with a room's name. */
const PLACE_TOKENS = ['room', 'place', 'lastPlace', 'elderPlace', 'changedPlace', 'riverTurnPlace', 'stashPlace'];
const PLACE = new RegExp(`\\{(${PLACE_TOKENS.join('|')})\\}`);

/** world/'s room names, read from its source: it registers them in init(), which needs a running game. */
const WORLD_NAMES: Record<string, string> = Object.fromEntries(
	[...readFileSync(new URL('../src/systems/world/index.ts', import.meta.url), 'utf8').matchAll(/'(room\.[\w-]+)':\s*(['"])(.*?)\2,/g)].map(([, key, , name]) => [key, name]),
);

/** A room's name as the game shows it. */
const nameOf = (id: string): string => RIVER_NAMES[`room.${id}`] ?? WORLD_NAMES[`room.${id}`] ?? '';
/** As notes, the Family tab and story/ fill it: lower case at the start, to sit mid-sentence. */
const midSentence = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

describe('rooms that take no article (#380)', () => {
	let lines: [string, string][] = [];

	beforeAll(() => {
		registerStrings({ ...Object.fromEntries(Object.values(ROOMS).map((r) => [r.name, nameOf(r.id)])), ...NOTE_STRINGS, ...STORY_STRINGS });
		registerSettingsStrings();
		registerPrepositions(NAME_PREPOSITIONS);
		registerNoArticle(NO_ARTICLE_NAMES);
		lines = [...stringTable()].filter(([key, text]) => !key.startsWith('test.') && PLACE.test(text));
	});

	it('finds the note, Family tab, chronicle and witness lines that name a room', () => {
		const keys = lines.map(([key]) => key);
		for (const key of ['note.died', 'note.turn.flood.two', 'note.change', 'family.fate.died', 'family.turn.room', 'family.change', 'story.chronicle.fell-alt', 'story.chronicle.changed.one']) expect(keys).toContain(key);
		expect(keys.some((k) => k.startsWith('story.') && !k.startsWith('story.chronicle.'))).toBe(true);
		expect(lines.length).toBeGreaterThan(60);
	});

	it('has every room\'s name as the game shows it', () => {
		for (const room of Object.values(ROOMS)) expect(nameOf(room.id), room.id).not.toBe('');
		expect(nameOf('dash-gap')).toBe('Broken lane');
		expect(nameOf('hunter-blind')).toBe("Hunter's blind");
	});

	it('lists only real rooms', () => {
		for (const id of NO_ARTICLE_ROOMS) expect(ROOMS[id], id).toBeDefined();
		expect([...NO_ARTICLE_ROOMS].sort()).toEqual(['heron-island', 'market-street']);
	});

	it('names a no-article room by its name alone in every line, and leaves every other room as written', () => {
		for (const room of Object.values(ROOMS)) {
			const name = nameOf(room.id);
			const place = midSentence(name);
			const bare = NO_ARTICLE_ROOMS.includes(room.id);
			const vars: Record<string, string | number> = { others: 3, deaths: 2, changedOthers: 2, generation: 4, coins: 12 };
			for (const token of PLACE_TOKENS) vars[token] = place;
			for (const [key, text] of lines) {
				const out = t(key, vars);
				const at = `${key} for ${room.id}: ${out}`;
				expect(out, at).not.toMatch(/\b(the|a|an|our|my) \1\b/i);
				expect(out, at).not.toMatch(/ {2}|^ | $/);
				if (bare) {
					expect(out.toLowerCase(), at).not.toContain(`the ${place}`);
					// "the {room}" became the name as registered; a line that wrote the token bare keeps it as filled.
					const articled = text.match(new RegExp(`\\b[Tt]he ${PLACE.source}`, 'g'))?.length ?? 0;
					expect(out.split(name).length - 1, at).toBeGreaterThanOrEqual(articled);
				} else {
					// What t() gave before #380: the preposition swapped, the article kept.
					const prep = ROOM_PREPOSITIONS[room.id];
					const before = text
						.replace(new RegExp(`\\b([Ii])n (the|our|my) (${PLACE.source})`, 'g'), (_, i: string, det: string, token: string) => `${i === 'I' ? prep.charAt(0).toUpperCase() + prep.slice(1) : prep} ${det} ${token}`)
						.replace(/\{(\w+)\}/g, (_, token: string) => String(vars[token] ?? `{${token}}`));
					expect(out, at).toBe(before);
				}
			}
		}
	});

	it('reads the same as the island\'s own lines', () => {
		const island = 'heron island';
		expect(t('note.died', { room: island })).toBe('I fell on Heron island.');
		expect(t('note.turn.flood.two', { room: island })).toBe('The river has flooded on Heron island and one other place.');
		expect(t('note.change', { room: island })).toBe('Heron island has changed since I passed.');
		expect(t('family.fate.died', { room: island })).toBe('Fell on Heron island');
		expect(t('family.turn.room', { room: island })).toBe('Heron island');
		expect(t('family.change', { room: island, state: 'flooded' })).toBe('Changed Heron island: flooded');
		expect(t('story.chronicle.fell-alt', { lastPlace: island, lastHeir: 'Jory', heir: 'Wren' })).toBe('Heron island was as far as Jory got. Wren will go further.');
		for (const key of ['note.change.heron-island.overgrown', 'note.change.heron-island.flooded']) expect(t(key), key).toContain('Heron island');
	});

	it('names the street the same way, with its own "on"', () => {
		const street = 'market street';
		expect(t('note.died', { room: street })).toBe('I fell on Market street.');
		expect(t('note.change', { room: street })).toBe('Market street has changed since I passed.');
		expect(t('family.fate.died', { room: street })).toBe('Fell on Market street');
		expect(t('family.change', { room: street, state: 'barricaded' })).toBe('Changed Market street: barricaded');
		expect(t('story.chronicle.fell-alt', { lastPlace: street, lastHeir: 'Jory', heir: 'Wren' })).toBe('Market street was as far as Jory got. Wren will go further.');
		expect(t('story.elder.stash', { stashPlace: street, stashHider: 'Jory' })).toBe('Jory hid something on Market street, just for you. I promised to tell you.');
		expect(t('note.change.market-street.opened-wall')).toContain('on Market street');
	});
});

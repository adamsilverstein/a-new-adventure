import type { GameEvents } from '@core/events';
import type { KingdomSave } from '@core/kingdom';
import { t } from '@core/strings';
import { ROOMS, START_ROOM } from '../world/rooms';
import { roomName } from './notes';

/** The seal whose breaking the family is told of (#803). */
export const TALE_SEAL = 'river-seal';

/** The tale's beats, seconds. */
const OPEN_S = 5;
const CLOSE_S = 6;
const PAGE_S = { alone: 2.4, shared: 3.4 } as const;
/** However long the family, its heirs take no longer than this. */
const HEIRS_S = 34;
/** Heirs on one page come into the light this far apart. */
const STAGGER_S = 0.45;
/** This many of the newest heirs get a sentence each. Older ones are only named, `NAMES` to a page. */
const TOLD = 30;
const NAMES = 8;

/** One heir's sentence: what kind of deed, the string and what fills it. */
export interface Deed {
	kind: string;
	key: string;
	vars: Record<string, string | number>;
}

/** What an heir did, best first, from what the save keeps anyway. Never empty. */
export function deedsOf(save: Readonly<KingdomSave>, generation: number): Deed[] {
	const records = save.history.filter((r) => r.generation === generation);
	const last = records.at(-1);
	const heir = last?.heirName ?? save.heir.name;
	const deeds: Deed[] = [];
	const add = (kind: string, vars: Deed['vars'] = {}, key = kind) => void deeds.push({ kind, key: `tale.${key}`, vars: { heir, ...vars } });
	for (const id of [TALE_SEAL, 'seal-stone']) if (save.seals[id]?.broken && save.seals[id].generation === generation) add('seal', {}, `seal.${id}`);
	for (const id of ['troll', 'old-stag']) {
		const outcome = save.guardians[id]?.deeds?.filter((d) => d.generation === generation).at(-1)?.outcome;
		if (outcome) add('guardian', {}, `${id}.${outcome}`);
	}
	const cape = save.history.find((r) => r.generation < generation && r.cape?.by === heir);
	if (cape) add('cape', { other: cape.heirName });
	const find = save.finds.filter((f) => f.generation === generation && f.source !== 'inherited-chest').at(-1);
	if (find) add('found', { item: t(`item.${find.itemId}`).replace(/^./, (c) => c.toLowerCase()) });
	const gift = records.find((r) => r.gift)?.gift;
	if (gift) add('gift', { other: gift.to });
	const first = Object.entries(save.rooms).filter(([id, r]) => id !== START_ROOM && id !== TALE_SEAL && r.visited && r.firstVisitedIn === generation).at(-1)?.[0];
	if (first) add('first', { room: roomName(ROOMS, first) });
	const coins = records.reduce((n, r) => n + r.coinsBanked, 0);
	if (coins > 0) add('coins', { coins }, coins === 1 ? 'coins.one' : 'coins');
	if (last?.cause === 'died' && last.roomId) add('fell', { room: roomName(ROOMS, last.roomId) });
	if (deeds.length === 0) add('set-out');
	return deeds;
}

/**
 * One deed an heir, oldest first and the living one last: each heir's best, or their next best where the
 * heir before did the same kind of thing. Two in a row with nothing to tell: the second is only named.
 */
export function familyTale(save: Readonly<KingdomSave>): Deed[] {
	const generations = [...new Set([...save.history.map((r) => r.generation), save.generation])].sort((a, b) => a - b);
	let before = '';
	return generations.map((generation) => {
		const deeds = deedsOf(save, generation);
		const best = deeds[0]!;
		const deed = best.kind === 'seal' ? best : (deeds.find((d) => d.kind !== before) ?? best);
		const silent = deed.kind === 'set-out' && before === 'set-out';
		before = deed.kind;
		return silent ? { ...deed, key: 'tale.name' } : deed;
	});
}

/** What is read out, and when: the words of each page and when it begins, when each heir comes into the light, and the length of it all. */
export interface TalePlan {
	pages: { at: number; text: string }[];
	/** When each heir but the teller comes, oldest first. */
	comes: number[];
	/** When the last page begins. */
	closeAt: number;
	seconds: number;
}

/** A number to begin a sentence with: a word up to twelve. */
const inWords = (n: number): string => (`tale.count.${n}` in TALE_STRINGS ? t(`tale.count.${n}`) : String(n));

export function planTale(tale: readonly Deed[]): TalePlan {
	const teller = tale.at(-1)!.vars.heir!;
	const older = Math.max(0, tale.length - TOLD);
	const each = tale.length <= 10 ? 1 : tale.length <= 20 ? 2 : 3;
	// Sharing a page, a deed is told in fewer words where it can be.
	const said = tale.map(({ key, vars }) => t(each > 1 && `${key}.short` in TALE_STRINGS ? `${key}.short` : key, vars));
	const groups: { text: string; heirs: number }[] = [];
	for (let i = 0; i < older; i += NAMES) {
		const names = tale.slice(i, Math.min(older, i + NAMES)).map((d) => d.vars.heir);
		groups.push({ text: `${names.join(', ')}.`, heirs: names.length });
	}
	for (let i = older; i < tale.length; i += each) groups.push({ text: said.slice(i, i + each).join(' '), heirs: Math.min(each, tale.length - i) });
	const pageS = Math.min(each === 1 ? PAGE_S.alone : PAGE_S.shared, HEIRS_S / groups.length);
	const pages = [{ at: 0, text: t('tale.open', { heir: teller }) }];
	const comes: number[] = [];
	groups.forEach((group, i) => {
		const at = OPEN_S + i * pageS;
		pages.push({ at, text: group.text });
		for (let n = 0; n < group.heirs; n++) comes.push(at + Math.min(STAGGER_S, pageS / group.heirs) * n);
	});
	const closeAt = OPEN_S + groups.length * pageS;
	pages.push({ at: closeAt, text: t(tale.length === 1 ? 'tale.close.one' : 'tale.close', { count: inWords(tale.length) }) });
	return { pages, comes: comes.slice(0, -1), closeAt, seconds: closeAt + CLOSE_S };
}

/** What draws the scene needs, without the words. */
export type Telling = Omit<GameEvents['home:telling'], 'at'>;

export const TALE_STRINGS: Record<string, string> = {
	'tale.prompt': 'Tell the family',
	'tale.open': 'The river seal is broken. That evening, {heir} told it from the beginning.',
	'tale.name': '{heir}.',
	'tale.seal.river-seal': '{heir} broke the river seal.',
	'tale.seal.seal-stone': '{heir} broke the forest seal.',
	'tale.troll.spared': '{heir} spared Old Tollan.',
	'tale.troll.slain': '{heir} slew Old Tollan.',
	'tale.troll.paid': "{heir} paid Old Tollan's toll.",
	'tale.troll.passed': "{heir} crossed Old Tollan's bridge.",
	'tale.old-stag.spared': '{heir} spared the Old Stag.',
	'tale.old-stag.slain': '{heir} slew the Old Stag.',
	'tale.old-stag.paid': '{heir} passed the Old Stag.',
	'tale.old-stag.passed': '{heir} passed the Old Stag.',
	'tale.cape': "{heir} brought {other}'s cape home.",
	'tale.cape.short': '{heir} won back a cape.',
	'tale.found': '{heir} found the {item}.',
	'tale.gift': '{heir} grew old here, and made a shield for {other}.',
	'tale.gift.short': '{heir} grew old here.',
	'tale.first': '{heir} was the first to see the {room}.',
	'tale.first.short': '{heir} saw the {room} first.',
	'tale.coins': '{heir} brought home {coins} coins.',
	'tale.coins.one': '{heir} brought home one coin.',
	'tale.fell': '{heir} got as far as the {room}.',
	'tale.fell.short': '{heir} reached the {room}.',
	'tale.set-out': '{heir} set out.',
	'tale.close': '{count} heirs, one fire. The castle gate is still shut. That is a tale for another evening.',
	'tale.count.2': 'Two',
	'tale.count.3': 'Three',
	'tale.count.4': 'Four',
	'tale.count.5': 'Five',
	'tale.count.6': 'Six',
	'tale.count.7': 'Seven',
	'tale.count.8': 'Eight',
	'tale.count.9': 'Nine',
	'tale.count.10': 'Ten',
	'tale.count.11': 'Eleven',
	'tale.count.12': 'Twelve',
	'tale.close.one': 'One heir, one fire. The castle gate is still shut. That is a tale for another evening.',
};

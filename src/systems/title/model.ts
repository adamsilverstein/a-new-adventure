import { lookFor } from '@art/heir/look';
import type { KingdomSave } from '@core/kingdom';
import { t } from '@core/strings';
import type { HeirLook } from '@core/types';

type Family = Pick<KingdomSave, 'seed' | 'generation' | 'heir' | 'history' | 'rooms' | 'bank' | 'seals'>;

/** Whether there is anything here to come back to. A kingdom nobody has walked in yet is a new player's. */
export function hasStory(save: Family): boolean {
	return save.generation > 1 || Object.values(save.rooms).some((room) => room.visited);
}

/** Who walks the ridge: the living heir, then each one before them, newest first. At most `most`. */
export function procession(save: Family, most: number): HeirLook[] {
	const past = save.history
		.filter((record) => record.generation < save.generation)
		.sort((a, b) => b.generation - a.generation)
		// An M1 save kept no looks. They follow from the seed, so the same faces come back.
		.map((record) => record.look ?? lookFor(save.seed, record.generation, 'old'));
	return [save.heir.look ?? lookFor(save.seed, save.generation, 'young'), ...past].slice(0, most);
}

/** What the family has to show for itself, for the line beside the buttons: "64 coins banked, 1 seal broken". Empty for none. */
export function deedsLine(save: Family): string {
	const count = (key: string, name: string, n: number) => (n === 0 ? null : n === 1 ? t(`${key}.one`) : t(key, { [name]: n }));
	const [first, second] = [count('title.coins', 'coins', save.bank), count('title.seals', 'seals', Object.values(save.seals).filter((seal) => seal.broken).length)].filter((line) => line !== null);
	return first && second ? t('title.and', { first, second }) : (first ?? '');
}

/** What the New kingdom question says is lost. */
export function eraseLine(save: Family): string {
	return save.generation > 1 ? t('title.erase.family', { heir: save.heir.name, generations: save.generation }) : t('title.erase.one', { heir: save.heir.name });
}

export type TitleKey = 'start' | 'next' | 'previous' | 'back' | null;

/**
 * What a key does on the title. Any key starts, so a returning player is one press from play, except those that
 * move between the buttons, the browser's own shortcuts, and Enter or Space on a button, which press it (null).
 */
export function titleKey(e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'repeat'>, on: { button: boolean; asking: boolean }): TitleKey {
	if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return null;
	if (e.key === 'ArrowRight' || e.key === 'ArrowDown') return 'next';
	if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') return 'previous';
	if (e.key === 'Escape') return 'back';
	if (['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'Dead', 'Unidentified', 'ContextMenu', 'PrintScreen'].includes(e.key)) return null;
	// Function and media keys belong to the browser and the machine.
	if (/^F\d+$/.test(e.key) || /^(Audio|Media|Brightness|Launch|Browser)/.test(e.key)) return null;
	if ((e.key === 'Enter' || e.key === ' ') && on.button) return null;
	// Nothing but its own two buttons answers the New kingdom question.
	return on.asking ? null : 'start';
}

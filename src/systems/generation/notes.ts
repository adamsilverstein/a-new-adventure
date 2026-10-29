import { t } from '@core/strings';
import type { RoomId } from '@core/types';
import type { RoomDef } from '../world/rooms';
import { FOREST_A_NOTES } from './notes-forest-a';
import { FOREST_B_NOTES } from './notes-forest-b';
import type { RoomChange } from './rules';

/** The family heirloom in the inherited chest. player/ makes the heir's smash heavier while it is granted. */
export const HEIRLOOM = 'founders-gauntlets';

export const STRINGS: Record<string, string> = {
	'item.founders-gauntlets': 'Founder\'s gauntlets',
	'note.founder.author': 'the founder',
	'note.founder': 'These gauntlets sealed the treasure. Smash whatever stands in your way, and bring the coins home.',
	'note.died': 'I fell in the {room}.',
	'note.keep': 'The gauntlets are yours now.',
	'note.change': 'The {room} has changed since I passed.',
	'note.change.pot-corridor.collapsed': 'The pot corridor floor has caved in. Dash across.',
	'note.change.pot-corridor.collapsed.died': 'The corridor floor caved in where I fell. Dash across.',
	'note.change.pot-corridor.collapsed.smashed': 'I smashed so many pots in the corridor that the floor gave way. Dash across.',
	'note.change.well-yard.flooded': 'The well has flooded the yard.',
	'note.change.well-yard.flooded.died': 'The well burst over the place I fell. The yard is under water.',
	'note.change.well-yard.flooded.smashed': 'I cracked the stones around the well, and now the yard floods.',
	'note.change.market-street.opened-wall': 'The shop front on market street fell in. Look behind it.',
	'note.change.market-street.opened-wall.died': 'The shop front fell in where I fell. Look behind it.',
	'note.change.market-street.opened-wall.smashed': 'I smashed up the market and the shop front fell in. Look behind it.',
	...FOREST_A_NOTES,
	...FOREST_B_NOTES,
};

/** First string key that exists, else the last one. */
function firstKnown(keys: string[]): string {
	return keys.find((k) => t(k) !== k) ?? keys[keys.length - 1]!;
}

function roomName(rooms: Record<RoomId, RoomDef>, id: RoomId | null): string {
	if (!id) return '';
	const key = rooms[id]?.name;
	const name = key && t(key) !== key ? t(key) : id.replace(/-/g, ' ');
	return name.toLowerCase();
}

/** One line per changed room, in the heir's voice, most remembered first. */
export function changeLine(rooms: Record<RoomId, RoomDef>, change: RoomChange): string {
	const base = `note.change.${change.roomId}.${change.stateId}`;
	return t(firstKnown([`${base}.${change.reason}`, base, 'note.change']), { room: roomName(rooms, change.roomId) });
}

/** The note the fallen heir leaves in the inherited chest for the next one. */
export function heirNote(rooms: Record<RoomId, RoomDef>, diedIn: RoomId | null, changes: RoomChange[]): string {
	const lines = diedIn ? [t('note.died', { room: roomName(rooms, diedIn) })] : [];
	lines.push(...changes.map((c) => changeLine(rooms, c)), t('note.keep'));
	return lines.join(' ');
}

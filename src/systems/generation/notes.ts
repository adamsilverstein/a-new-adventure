import { t } from '@core/strings';
import type { KingdomSave, RoomRecord, Stash } from '@core/kingdom';
import type { RoomId } from '@core/types';
import { RIVER_NOTES, type RoomDef } from '../world/rooms';
import { FOREST_A_NOTES } from './notes-forest-a';
import { FOREST_B_NOTES } from './notes-forest-b';
import type { ChangeReason } from '@core/types';
import type { RoomChange, RoomDeeds } from './rules';

/** The family heirloom in the inherited chest. player/ makes the heir's smash heavier while it is granted. */
export const HEIRLOOM = 'founders-gauntlets';

export const STRINGS: Record<string, string> = {
	'item.founders-gauntlets': 'Founder\'s gauntlets',
	'note.founder.author': 'the founder',
	'note.founder': 'These gauntlets sealed the treasure. Smash whatever stands in your way, and bring the coins home.',
	'note.died': 'I fell in the {room}.',
	'grudge.home': "{heir}'s cape comes home.",
	'note.grudge': '{name} did it, and took my cape and my coins. Bring them home.',
	'note.grudge.bare': '{name} did it, and took my cape. Bring it home.',
	'note.home': 'I came home, and grew old by the fire. The shield is for you.',
	'note.keep': 'The gauntlets are yours now.',
	'note.boat': "Minnow leaves a boat at the willow gate for us now. It rows to the fisher's hut.",
	'note.seal.seal-stone': 'I broke the forest seal. The waystone in the village square takes you there now.',
	'note.seal.river-seal': 'I broke the river seal. The castle gate beyond it is still shut.',
	'note.change': 'The {room} has changed since I passed.',
	'note.turn.flood.two': 'The river has flooded in the {room} and one other place.',
	'note.turn.flood.more': 'The river has flooded in the {room} and {others} other places.',
	'note.turn.flood.unseen': 'The river has flooded somewhere the family has not been yet.',
	'note.turn.silt.two': 'The river has fallen back in the {room} and one other place.',
	'note.turn.silt.more': 'The river has fallen back in the {room} and {others} other places.',
	'note.turn.silt.unseen': 'The river has fallen back somewhere the family has not been yet.',
	'note.stash.hidden': 'I left the family blade in a chest in the {room}. Its crest opens for your child, not for you.',
	'note.stash.ready': '{name} left the family blade in the {room}. The crest should open for you now.',
	'note.change.pot-corridor.collapsed': 'The pot corridor floor has caved in. Dash across.',
	'note.change.pot-corridor.collapsed.died': 'The corridor floor caved in where I fell. Dash across.',
	'note.change.pot-corridor.collapsed.smashed': 'I smashed so many pots in the corridor that the floor gave way. Dash across.',
	'note.change.well-yard.flooded': 'The well has flooded the yard.',
	'note.change.well-yard.flooded.died': 'The well burst over the place I fell. The yard is under water.',
	'note.change.well-yard.flooded.smashed': 'I cracked the stones around the well, and now the yard floods.',
	'note.change.market-street.opened-wall': 'The shop front on Market street fell in. Look behind it.',
	'note.change.market-street.opened-wall.died': 'The shop front fell in where I fell. Look behind it.',
	'note.change.market-street.opened-wall.smashed': 'I smashed up the market and the shop front fell in. Look behind it.',
	'note.change.pot-corridor.bridged': 'The village has filled in the corridor collapse and stacked new pots across it.',
	'note.change.pot-corridor.bridged.died': 'They built a causeway over the hole where I fell, and stacked pots across it.',
	'note.change.pot-corridor.bridged.smashed': 'I smashed the pots by the old collapse again, and the village has stacked new ones on the causeway.',
	'note.change.well-yard.overgrown': 'The flood has drained from the well yard and left it wild. Mind the thickets.',
	'note.change.well-yard.overgrown.died': 'The yard where I fell has gone wild since the flood drained.',
	'note.change.well-yard.overgrown.fought': 'Since the fight in the well yard nobody tends it. It is all thicket now.',
	'note.change.market-street.barricaded': 'The shopkeeper has barricaded the broken shop front. Smash in for the new stock.',
	'note.change.market-street.barricaded.died': 'They barricaded the shop front where I fell. Smash in for the new stock.',
	'note.change.market-street.barricaded.smashed': 'I smashed up the market again, so the shopkeeper barricaded the shop. Smash in for the new stock.',
	...FOREST_A_NOTES,
	...FOREST_B_NOTES,
	...RIVER_NOTES,
};

/** Guardian outcomes that change rooms. */
const deedReasons: readonly ChangeReason[] = ['spared', 'slain', 'paid'];

/** First string key that exists, else the last one. */
function firstKnown(keys: string[]): string {
	return keys.find((k) => t(k) !== k) ?? keys[keys.length - 1]!;
}

export function roomName(rooms: Record<RoomId, RoomDef>, id: RoomId | null): string {
	if (!id) return '';
	const key = rooms[id]?.name;
	const name = key && t(key) !== key ? t(key) : id.replace(/-/g, ' ');
	return name.toLowerCase();
}

/** A guardian's own room tells its deed first, so the bridge foot's cairn never comes before "I felled the troll" (#340). */
export function guardianRoomsFirst(rooms: Record<RoomId, RoomDef>, changes: readonly RoomChange[]): RoomChange[] {
	const rank = (c: RoomChange): number => (deedReasons.includes(c.reason) && rooms[c.roomId]?.states.base?.spawns.some((sp) => sp.kind === 'guardian') ? 0 : 1);
	return [...changes].sort((a, b) => rank(a) - rank(b));
}

/** One line per changed room, in the heir's voice, most remembered first. */
export function changeLine(rooms: Record<RoomId, RoomDef>, change: RoomChange): string {
	const base = `note.change.${change.roomId}.${change.stateId}`;
	return t(firstKnown([`${base}.${change.reason}`, base, 'note.change']), { room: roomName(rooms, change.roomId) });
}

/** The river's turn as the note tells it: the rooms it moved, and whether the first is one the family has seen. */
export interface ToldTurn {
	changes: RoomChange[];
	named: boolean;
}

/** `turn` with the rooms the family has visited first, otherwise in order; named only if there is one (#212). */
export function tellTurn(turn: readonly RoomChange[], records: Readonly<Record<RoomId, RoomRecord | undefined>>): ToldTurn {
	const seen = (c: RoomChange): number => (records[c.roomId]?.visited ? 0 : 1);
	const changes = [...turn].sort((a, b) => seen(a) - seen(b));
	return { changes, named: changes.length > 0 && seen(changes[0]!) === 0 };
}

/**
 * The river's turn in the note. One room gets its own line; more are told in one
 * sentence that names the first and counts the rest, so a flood year's note stays
 * a letter (#359). The map and the door tells show each room. A turn that moved
 * only rooms the family hasn't seen names none (#212).
 */
export function turnLines(rooms: Record<RoomId, RoomDef>, turn: ToldTurn): string[] {
	const first = turn.changes[0];
	if (!first) return [];
	const kind = rooms[first.roomId]?.states[first.stateId]?.tell?.kind === 'silted' ? 'silt' : 'flood';
	if (!turn.named) return [t(`note.turn.${kind}.unseen`)];
	if (turn.changes.length === 1) return [changeLine(rooms, first)];
	const others = turn.changes.length - 1;
	return [t(`note.turn.${kind}.${others === 1 ? 'two' : 'more'}`, { room: roomName(rooms, first.roomId), others })];
}

/** The form that keeps a guardian's room once the guardian has been slain. The troll leaves none. */
export const GUARDIAN_HEIRS: Readonly<Record<string, string>> = { 'old-stag': 'fawn' };

/**
 * Which later form the heir met, by the room it keeps: the fawn, if the stag had
 * been slain before this heir's own deed. `guardians` is the kingdom's memory,
 * which already counts that deed.
 */
export function guardianForms(
	rooms: Record<RoomId, RoomDef>,
	deeds: Readonly<Record<RoomId, RoomDeeds | undefined>>,
	guardians: Readonly<Record<string, { slain: number } | undefined>>,
): Record<RoomId, string> {
	const forms: Record<RoomId, string> = {};
	for (const [roomId, d] of Object.entries(deeds)) {
		const keeper = rooms[roomId]?.states.base?.spawns.find((sp) => sp.kind === 'guardian');
		const form = keeper && GUARDIAN_HEIRS[keeper.id];
		if (!d?.guardian || !form) continue;
		const before = (guardians[keeper.id]?.slain ?? 0) - (d.guardian === 'slain' ? 1 : 0);
		if (before > 0) forms[roomId] = form;
	}
	return forms;
}

/** The seals the current heir broke, in the order they were broken in the save. */
export function sealsBrokenBy(save: Pick<KingdomSave, 'seals' | 'generation'>): string[] {
	return Object.entries(save.seals)
		.filter(([, s]) => s.broken && s.generation === save.generation)
		.map(([id]) => id);
}

/**
 * The note the fallen heir leaves in the inherited chest for the next one.
 * `turn` is the river's turn at this handoff: not the heir's deed, but they saw it.
 * A bare list of changes names its first room; `tellTurn` says whether the family has seen it.
 * `deeds` lets a guardian deed its room's change doesn't tell still be told (`note.deed.<room>.<deed>`),
 * and `forms` says which guardian it was when not the first (`note.deed.<room>.<deed>.<form>`).
 * `seals` are the seals this heir broke, told after their own changes (`note.seal.<seal>`, #517).
 * `home`: they did not fall but grew old by the fire (#589).
 * `thief`: the enemy that felled them and has their cape, and whether they had coins to lose (#638).
 * `boat`: they were the first at the fisher's hut, so Minnow's boat is the next heir's (#724).
 */
export function heirNote(
	rooms: Record<RoomId, RoomDef>,
	diedIn: RoomId | null,
	changes: RoomChange[],
	turn: RoomChange[] | ToldTurn = [],
	stashes: Stash[] = [],
	generation = 0,
	deeds: Readonly<Record<RoomId, RoomDeeds>> = {},
	forms: Readonly<Record<RoomId, string>> = {},
	seals: readonly string[] = [],
	home = false,
	thief?: { name: string; coins: boolean },
	boat = false,
): string {
	const lines = home ? [t('note.home')] : diedIn ? [t('note.died', { room: roomName(rooms, diedIn) })] : [];
	if (thief) lines.push(t(thief.coins ? 'note.grudge' : 'note.grudge.bare', { name: thief.name }));
	// A deed the room's own change doesn't tell still gets its line: sparing a troll whose bridge was
	// already mended (#340), or the Old Stag, whose glade has no state for it (#360).
	for (const [roomId, d] of Object.entries(deeds)) {
		if (!d.guardian) continue;
		const told = changes.some((c) => c.roomId === roomId && rooms[roomId]?.states[c.stateId]?.deeds?.includes(d.guardian!));
		const base = `note.deed.${roomId}.${d.guardian}`;
		const key = firstKnown([`${base}.${forms[roomId]}`, base]);
		if (!told && t(key) !== key) lines.push(t(key));
	}
	const ordered = guardianRoomsFirst(rooms, changes);
	const sealLines = seals.map((id) => `note.seal.${id}`).filter((key) => t(key) !== key).map((key) => t(key));
	lines.push(...ordered.map((c) => changeLine(rooms, c)), ...sealLines, ...turnLines(rooms, Array.isArray(turn) ? { changes: turn, named: true } : turn));
	if (boat) lines.push(t('note.boat'));
	// The grandfather's chest: tell the child it's there, and the grandchild it's theirs.
	for (const s of stashes.filter((x) => !x.opened)) {
		if (s.hiddenBy.generation === generation) lines.push(t('note.stash.hidden', { room: roomName(rooms, s.roomId) }));
		else if (s.opensFrom === generation + 1) lines.push(t('note.stash.ready', { name: s.hiddenBy.name, room: roomName(rooms, s.roomId) }));
	}
	lines.push(t('note.keep'));
	return lines.join(' ');
}

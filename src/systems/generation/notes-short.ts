import { t } from '@core/strings';
import type { Stash } from '@core/kingdom';
import type { RoomId } from '@core/types';
import type { RoomDef } from '../world/rooms';
import { changeLine, guardianRoomsFirst, roomName } from './notes';
import type { RoomChange } from './rules';

/** Most words the short letter may run to: read at a glance, in the five seconds hud/ shows it. */
export const SHORT_NOTE_WORDS = 20;

/** What a change means for the heir who sets out next, most useful first. */
const RANKS = ['open', 'danger', 'rest'] as const;
type Rank = (typeof RANKS)[number];

/**
 * One line per room state for the letter shown in play (#634): what it is like there now, then what to do about it.
 * The place is not named, since the letter puts it in front ("At the weir, ...") or has just said it ("I fell at the weir.").
 * Ten words at most. `open`: a way or a prize the next heir can use. `danger`: something in their way. `rest`: good to know.
 */
const LINES: Record<RoomId, Record<string, readonly [Rank, string]>> = {
	'pot-corridor': {
		collapsed: ['danger', 'The floor has caved in. Dash across.'],
		bridged: ['open', 'There is a causeway over the hole, and new pots.'],
	},
	'market-street': {
		'opened-wall': ['open', 'The shop front fell in. Look behind it.'],
		barricaded: ['open', 'The shop is boarded up. Smash in for new stock.'],
	},
	'well-yard': {
		flooded: ['danger', 'The well burst. The yard is under water.'],
		overgrown: ['danger', 'The flood has drained. Mind the thickets.'],
	},
	'forest-edge': {
		overgrown: ['rest', 'Brambles have crept over the pot trail.'],
		scorched: ['open', 'The brambles burned back. The grove stands open.'],
	},
	'bramble-path': {
		scorched: ['open', 'The hedges burned down to stumps. Walk through.'],
		overgrown: ['danger', 'Brambles have closed both lanes. Smash through.'],
	},
	'ember-hollow': {
		cleared: ['open', 'The brambles are cut back and the wood stacked.'],
		collapsed: ['danger', 'The floor has sunk. Go round, or dash it.'],
	},
	'mossy-bridge': {
		flooded: ['open', 'Silt has made a ford out to the island.'],
		collapsed: ['danger', 'The west bank fell in. Two dashes to cross now.'],
	},
	'woodcutter-camp': {
		cleared: ['open', 'There is a path cut to the forest edge now.'],
		scorched: ['rest', 'Fire drove the woodcutters out. Their path is still open.'],
	},
	'fallen-oak': {
		cleared: ['open', 'There is a way sawn through the trunk now.'],
		overgrown: ['danger', 'Brambles have filled the cut in the trunk.'],
	},
	'swarm-hive': {
		scorched: ['rest', 'The hive tree burned out. Fewer of them now.'],
		overgrown: ['danger', 'A second hive has grown. Two swarms now.'],
	},
	'mushroom-ring': {
		overgrown: ['danger', 'The ring has grown tall. Go in from the south.'],
		scorched: ['rest', 'The whole ring has burned to ash.'],
	},
	'hunter-blind': {
		scorched: ['rest', 'The hides burned down. No more arrows from them.'],
		overgrown: ['danger', 'The thorns are back. Watch the east hide.'],
	},
	'sunken-path': {
		flooded: ['open', 'The stream filled the middle ditch. You can wade it.'],
		collapsed: ['danger', 'The trail caved in at the east bend. Dash across.'],
	},
	'old-shrine': {
		overgrown: ['danger', 'Brambles closed the stone ring. Go round, or cut through.'],
		cleared: ['open', 'The ring is clear, with offerings by the chest.'],
	},
	'thorn-maze': {
		scorched: ['open', 'Fire burned a road through. The corner alcove stands open.'],
		overgrown: ['danger', 'Thorns closed the west paths. Cut through the middle.'],
	},
	'stag-approach': {
		fallen: ['danger', 'A great tree came down. Go round its east end.'],
		flooded: ['danger', 'The stream is dammed. The avenue is a pond now.'],
	},
	'guardian-glade': {
		scorched: ['rest', 'Fire took the west trees. The ring is broken.'],
		overgrown: ['danger', 'Thickets closed the ring. Only the two paths lead out.'],
	},
	'seal-stone': {
		overgrown: ['rest', 'Brambles have grown over the seal.'],
		cleared: ['open', 'The way to the seal is clear now.'],
	},
	'willow-gate': {
		overgrown: ['rest', 'Willow saplings have grown up over the lawn.'],
		flooded: ['danger', 'The river rose. Mind the backwater by the east door.'],
	},
	'reed-shallows': {
		flooded: ['danger', 'The north lane is drowned. Take the south one.'],
		silted: ['open', 'Silt has filled the water. Walk out to both casters.'],
	},
	'mill-race': {
		cleared: ['open', 'There is a second footbridge over the race now.'],
		collapsed: ['danger', 'The bank took the footbridge down with it. Dash across.'],
	},
	'ferry-landing': {
		cleared: ['open', 'The ferry runs to the willow gate now.'],
		flooded: ['danger', 'A deep cut runs down from the north door.'],
	},
	'drowned-orchard': {
		overgrown: ['rest', 'Reeds and young apple trees have filled the rows.'],
		silted: ['open', 'The water has drained. Only one pool is left.'],
	},
	'toll-house': {
		scorched: ['rest', 'Fire has left only the low walls.'],
		flooded: ['danger', 'The ford rose. Mind the cut by the east door.'],
	},
	'stepping-stones': {
		flooded: ['danger', 'High water covers the middle. Cross at the ends.'],
		silted: ['open', 'A sandbar has risen. Two dashes now, not three.'],
	},
	'heron-island': {
		overgrown: ['danger', 'Reeds closed the west shore. Dash over further south.'],
		flooded: ['danger', 'High water cut off the east end and its chest.'],
	},
	'fishers-hut': {
		flooded: ['danger', 'The footbridge is under water. Dash across.'],
		silted: ['open', 'Silt has closed the far channel at its east end.'],
	},
	weir: {
		flooded: ['danger', 'The pond spilled over and cut the landing in two.'],
		collapsed: ['open', 'The boards jammed. Walk over to the west bank.'],
	},
	'otter-holt': {
		flooded: ['danger', 'The stream has split. Two dashes to the far side.'],
		cleared: ['open', 'Break both walls, and you can walk round the stream.'],
	},
	'bridge-foot': {
		garden: ['rest', 'The troll keeps a garden now.'],
		cairn: ['rest', "The troll's club lies by a cairn now."],
	},
	'ruined-bridge': {
		mended: ['open', 'The troll has mended every plank. Walk across.'],
		fallen: ['danger', 'The span fell with the troll. Take the old ford.'],
	},
	'old-ford': {
		flooded: ['danger', 'The channels run wider, but still a dash each.'],
		silted: ['open', 'The water fell back. The toll house way is open.'],
	},
	'river-seal': {
		overgrown: ['rest', 'Scrub has grown up round the stone.'],
		flooded: ['danger', 'The river cut the landing. Dash it from the bridge.'],
	},
};

const lineKey = (roomId: RoomId, stateId: string): string => `note.short.${roomId}.${stateId}`;

export const SHORT_STRINGS: Record<string, string> = {
	// How an heir fell, when the enemy that did it has their cape (#638). In place of `note.died`.
	'note.short.grudge': '{name} got me in the {room}.',
	// After it, where there is room.
	'note.short.cape': 'It has my cape.',
	// Where there is no room for the place either.
	'note.short.grudge.bare': '{name} got me.',
	'note.short.home': 'I came home. Keep the shield.',
	'note.short.seal.seal-stone': 'I broke the forest seal. The village waystone takes you there now.',
	'note.short.seal.river-seal': 'I broke the river seal. The castle gate is still shut.',
	// The first heir at the fisher's hut (#724): from the next one on the boat lies at the willow gate.
	'note.short.boat': "Minnow's boat waits at the willow gate. Row it to the fisher's hut.",
	'note.short.stash.ready': "{name}'s blade lies in the {room}. Its chest opens for you.",
	'note.short.stash.hidden': 'I hid the family blade in the {room}, for your child.',
	// Nothing changed that the family has seen.
	'note.short.none': 'Go further than I did.',
	// Not a line of its own: the place, then a room's line with a small first letter.
	'letter.elsewhere': 'In the {room}, {line}',
	...Object.fromEntries(Object.entries(LINES).flatMap(([roomId, states]) => Object.entries(states).map(([stateId, [, text]]) => [lineKey(roomId, stateId), text]))),
};

/** What an heir leaves the next one, as far as the short letter needs it. */
export interface LetterFacts {
	/** Where they fell; null when they came home. */
	fellIn: RoomId | null;
	home?: boolean;
	/** The enemy that felled them and has their cape (#638). */
	thief?: string;
	/** The rooms their deeds changed. */
	changes?: readonly RoomChange[];
	/** The river's turn, only the rooms the family has seen: the others are never named (#212). */
	turn?: readonly RoomChange[];
	seals?: readonly string[];
	stashes?: readonly Stash[];
	/** They were the first at the fisher's hut, so Minnow's boat is the next heir's (#724). */
	boat?: boolean;
	/** The writer's own generation. */
	generation?: number;
}

/**
 * The letter as play shows it (#634): how its writer's life ended, then the one change that matters most to whoever
 * sets out next. The whole letter (`heirNote`) is kept for the Family tab.
 */
export function shortNote(rooms: Record<RoomId, RoomDef>, { fellIn, home = false, changes = [], turn = [], seals = [], stashes = [], generation = 0, boat = false, thief }: LetterFacts): string {
	/** `here`: about the room they fell in, which the line leaves to the opening to name. */
	const news: { rank: Rank; text: string; here?: boolean }[] = [];
	const closed = stashes.filter((s) => !s.opened);
	for (const s of closed) if (s.opensFrom === generation + 1) news.push({ rank: 'open', text: t('note.short.stash.ready', { name: s.hiddenBy.name, room: roomName(rooms, s.roomId) }) });
	for (const id of seals) {
		const key = `note.short.seal.${id}`;
		if (t(key) !== key) news.push({ rank: id === 'seal-stone' ? 'open' : 'rest', text: t(key) });
	}
	if (boat) news.push({ rank: 'open', text: t('note.short.boat') });
	for (const change of [...guardianRoomsFirst(rooms, changes), ...turn]) {
		const key = lineKey(change.roomId, change.stateId);
		const line = t(key);
		if (line === key) news.push({ rank: 'rest', text: changeLine(rooms, change) });
		else news.push({ rank: LINES[change.roomId]![change.stateId]![0], here: change.roomId === fellIn, text: change.roomId === fellIn ? line : t('letter.elsewhere', { room: roomName(rooms, change.roomId), line: line[0]!.toLowerCase() + line.slice(1) }) });
	}
	for (const s of closed) if (s.hiddenBy.generation === generation) news.push({ rank: 'rest', text: t('note.short.stash.hidden', { room: roomName(rooms, s.roomId) }) });
	const best = RANKS.map((rank) => news.find((n) => n.rank === rank)).find((n) => n);
	const told = best?.text ?? t('note.short.none');
	const note = (...parts: string[]) => parts.filter(Boolean).join(' ');
	if (home || !fellIn) return note(home ? t('note.short.home') : '', told);
	const room = roomName(rooms, fellIn);
	if (!thief) return note(t('note.died', { room }), told);
	// Its name matters most, then the news, then the place. The cape can be seen on it.
	const felled = t('note.short.grudge', { name: thief, room });
	const fits = [note(felled, t('note.short.cape'), told), note(felled, told)].find((text) => text.split(/\s+/).length <= SHORT_NOTE_WORDS);
	return fits ?? note(best?.here ? felled : t('note.short.grudge.bare', { name: thief }), told);
}

/** A letter saved before the short one was written with it (and the founder's, which is short already): its opening sentences, as many as fit. */
export function openingOf(text: string): string {
	const sentences = text.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) ?? [];
	let out = '';
	for (const sentence of sentences) {
		if (out && (out + sentence).trim().split(/\s+/).length > SHORT_NOTE_WORDS) break;
		out += sentence;
	}
	return out.trim();
}

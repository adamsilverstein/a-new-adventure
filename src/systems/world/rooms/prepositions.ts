import type { RoomId } from '@core/types';

/**
 * How each room's name sits after "fell": in a room you're inside, at a landmark, on a path or a
 * bridge. Every room is listed, so a new room has to choose (rooms.test.ts). world/ registers them
 * with the names, and t() swaps "in the {room}" for the right one (#340).
 */
export const ROOM_PREPOSITIONS: Record<RoomId, 'in' | 'at' | 'on'> = {
	village: 'in',
	'pot-corridor': 'in',
	'dash-gap': 'on',
	'cracked-wall': 'in',
	'back-alley': 'in',
	'market-street': 'on',
	chapel: 'in',
	'well-yard': 'in',
	cellar: 'in',
	'forest-edge': 'at',
	'bramble-path': 'on',
	'ember-hollow': 'in',
	'mossy-bridge': 'on',
	'woodcutter-camp': 'in',
	'fallen-oak': 'at',
	'swarm-hive': 'at',
	'mushroom-ring': 'in',
	'hunter-blind': 'in',
	'sunken-path': 'on',
	'old-shrine': 'at',
	'thorn-maze': 'in',
	'stag-approach': 'on',
	'guardian-glade': 'in',
	'seal-stone': 'at',
	'willow-gate': 'at',
	'reed-shallows': 'in',
	'mill-race': 'at',
	'ferry-landing': 'at',
	'drowned-orchard': 'in',
	'toll-house': 'at',
	'stepping-stones': 'on',
	'heron-island': 'on',
	'fishers-hut': 'at',
	weir: 'at',
	'otter-holt': 'at',
	'bridge-foot': 'at',
	'ruined-bridge': 'on',
	'old-ford': 'at',
	'river-seal': 'at',
};

/** The table keyed by name key, as registerPrepositions() takes it. */
export const NAME_PREPOSITIONS: Record<string, string> = Object.fromEntries(
	Object.entries(ROOM_PREPOSITIONS).map(([id, prep]) => [`room.${id}`, prep]),
);

/**
 * Rooms named without "the": an island or a street goes by its name, as in magic/'s item lines ("Was given a skipping stone on Heron island.").
 * t() drops the article wherever a line writes "the {room}" (#380).
 */
export const NO_ARTICLE_ROOMS: readonly RoomId[] = ['heron-island', 'market-street'];

/** Their name keys, as registerNoArticle() takes them. */
export const NO_ARTICLE_NAMES: readonly string[] = NO_ARTICLE_ROOMS.map((id) => `room.${id}`);

import { RIVER_PLACES } from '../../world/rooms';
import type { Storylet } from '../storylets';

/** Ambient lines on entering a room. No speaker: hud/ shows them as the narrator. */
export const PLACES: Storylet[] = [
	// Says the river is open (#334), once: three conditions, so it outranks the doorstep's other lines.
	{ id: 'place.waystone', channel: 'place', when: { here: 'village', 'seal:seal-stone': true, 'waystone:village-square': true }, line: 'story.place.waystone', once: true },
	// And that the family needn't walk the whole forest any more (#802), until the seal's own line above.
	{ id: 'place.waystone-ring', channel: 'place', when: { here: 'village', 'waystone:mushroom-ring': true, 'waystone:seal-stone': { exists: false } }, line: 'story.place.waystone-ring', once: true, weight: 1000 },
	// Says the danger has grown (#569), once a level. The weight puts it ahead of the flowers, which come back for the next heir.
	{ id: 'place.danger-1', channel: 'place', when: { here: 'village', danger: 1 }, line: 'story.place.danger-1', once: true, weight: 1000 },
	{ id: 'place.danger-2', channel: 'place', when: { here: 'village', danger: 2 }, line: 'story.place.danger-2', once: true, weight: 1000 },
	{ id: 'place.danger-3', channel: 'place', when: { here: 'village', danger: 3 }, line: 'story.place.danger-3', once: true, weight: 1000 },
	// The family's first sight of the boat (#724), ahead of whatever the river has done to the bank: the last two hold whenever the boat is there, and put it first.
	{ id: 'place.boat', channel: 'place', when: { here: 'willow-gate', boat: true, 'visited:fishers-hut': true, generation: { gte: 2 } }, line: 'story.place.boat', once: true, weight: 1000 },
	{ id: 'place.home', channel: 'place', when: { here: 'village', lastCause: 'died' }, line: 'story.place.home', cooldown: 1 },
	{ id: 'place.home-fire', channel: 'place', when: { here: 'village', lastCause: 'banked' }, line: 'story.place.home-fire', cooldown: 1 },
	// Three ways to say it, drawn by seed, so each heir's death spot doesn't read the same (#212).
	{ id: 'place.fell-here', channel: 'place', when: { hereIsLastRoom: true, lastCause: 'died' }, line: 'story.place.fell-here', cooldown: 1 },
	{ id: 'place.fell-here-2', channel: 'place', when: { hereIsLastRoom: true, lastCause: 'died' }, line: 'story.place.fell-here-2', cooldown: 1 },
	{ id: 'place.fell-here-3', channel: 'place', when: { hereIsLastRoom: true, lastCause: 'died' }, line: 'story.place.fell-here-3', cooldown: 1 },
	{ id: 'place.fell-here-again', channel: 'place', when: { hereIsLastRoom: true, lastCause: 'died', lastRoomDeaths: { gte: 2 } }, line: 'story.place.fell-here-again', cooldown: 1 },
	{ id: 'place.relic-here', channel: 'place', when: { relicHere: true }, line: 'story.place.relic-here', cooldown: 1 },
	// The living heir's own pouch, set down by a reload: nobody has fallen (#417).
	{ id: 'place.pouch-here', channel: 'place', when: { pouchHere: true }, line: 'story.place.pouch-here', cooldown: 1 },
	{ id: 'place.flooded', channel: 'place', when: { here: 'well-yard', hereState: 'flooded' }, line: 'story.place.flooded', once: true },
	{ id: 'place.collapsed', channel: 'place', when: { here: 'pot-corridor', hereState: 'collapsed' }, line: 'story.place.collapsed', once: true },
	{ id: 'place.opened-wall', channel: 'place', when: { here: 'market-street', hereState: 'opened-wall' }, line: 'story.place.opened-wall', once: true },
	{ id: 'place.gate', channel: 'place', when: { here: 'back-alley' }, line: 'story.place.gate', once: true },
	{ id: 'place.chapel', channel: 'place', when: { here: 'chapel', generation: { gte: 2 } }, line: 'story.place.chapel', once: true },
	{ id: 'place.forest', channel: 'place', when: { here: 'forest-edge' }, line: 'story.place.forest', once: true },
	// River states' lines live in the room files (world/rooms/river); the first-sight one outranks the later one.
	...RIVER_PLACES.map(
		(p): Storylet => ({ id: p.key.replace(/^story\./, ''), channel: 'place', when: { here: p.room, hereState: p.state, ...(p.changedNow ? { hereChangedNow: true } : {}) }, line: p.key, once: true }),
	),
];

export const PLACE_STRINGS: Record<string, string> = {
	'story.place.waystone': 'The waystone by the doorstep is lit. It leads to the seal, and the river lies beyond.',
	'story.place.waystone-ring': 'The waystone by the doorstep has woken. It leads to the mushroom ring, halfway to the stag.',
	'story.place.danger-1': 'Word of the family has spread past the gate. The wild things hunt in company now.',
	'story.place.danger-2': 'Fresh tracks circle the forest gate, more than last season. The wilds are wary of the family now.',
	'story.place.danger-3': 'The whole wild is awake. Whatever waits out there waits in numbers for {heir}.',
	'story.place.boat': "Minnow's boat lies at the bank, left for the family. It knows the way to the fisher's hut.",
	'story.place.home': 'Someone has left flowers on the doorstep for {lastHeir}.',
	'story.place.home-fire': "{lastHeir} came home for good. The old boots are on the step.",
	'story.place.fell-here': 'This is where {lastHeir} fell. The place feels quieter for it.',
	'story.place.fell-here-2': 'The ground still remembers {lastHeir}. Step softly here.',
	'story.place.fell-here-3': '{lastHeir} made a last stand here. The air is very still.',
	'story.place.fell-here-again': '{lastRoomDeathsWord} of the family have fallen here now, {lastHeir} the latest.',
	'story.place.relic-here': "Something of the family's glints here, left by a fallen heir.",
	'story.place.pouch-here': 'Your pouch waits here, just where you left it.',
	'story.place.flooded': "Water laps over the well's lip. The yard has become a pond.",
	'story.place.collapsed': 'The floor has given way. Old pots lie in pieces far below.',
	'story.place.opened-wall': 'The shop front has fallen in. Something waits in the back room.',
	'story.place.gate': 'North stands the forest gate. The trees beyond are older than the kingdom.',
	'story.place.chapel': "Someone has carved the family's names beside the chapel door.",
	'story.place.forest': 'The branches close overhead. Somewhere ahead, the seal is waiting.',
	...Object.fromEntries(RIVER_PLACES.map((p) => [p.key, p.text])),
};

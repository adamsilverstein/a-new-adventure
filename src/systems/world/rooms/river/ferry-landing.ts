import { deriveState } from '../derive';
import type { NpcDef, RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The river runs down the east side, a deep channel with a jetty across it to the ferry door.
 * The ferryman is gone in base, so the ferry door is barred and his hut stands empty; a caster
 * by the hut and a rusher on the path guard the way north.
 */
const base: RoomStateDef = {
	label: 'Ferry landing',
	blocks: [
		{ id: 'near-shallows', kind: 'water', x: 5, z: 0, w: 1.5, d: 16 },
		{ id: 'river-n', kind: 'gap', x: 6.5, z: -4.4, w: 1.5, d: 7.2 },
		{ id: 'river-s', kind: 'gap', x: 6.5, z: 4.4, w: 1.5, d: 7.2 },
		// Chasers cross the jetty too (#139).
		{ id: 'jetty', kind: 'plank', x: 6.5, z: 0, w: 1.5, d: 1.6 },
		{ id: 'far-shallows', kind: 'water', x: 8.625, z: 0, w: 2.75, d: 16 },
		{ id: 'mooring-post', kind: 'pillar', x: 5, z: -1.4, w: 0.3, d: 0.3, h: 1.2 },
		{ id: 'ferry-hut', kind: 'wall', x: -6.5, z: -4.5, w: 4.5, d: 3.5, h: 2.6 },
		{ id: 'willow-sw', kind: 'tree', x: -8.5, z: 6.3, w: 1.4, d: 1.4 },
	],
	props: [
		{ id: 'landing-chest', kind: 'chest', x: -8.2, z: 3.8, loot: 12 },
		{ id: 'hut-barrel', kind: 'barrel', x: -3.5, z: -2.2, loot: 4 },
		{ id: 'jetty-crate', kind: 'crate', x: 4.6, z: 2.8, loot: 3 },
		{ id: 'landing-pot-1', kind: 'pot', x: 2.5, z: -5, loot: 2 },
		{ id: 'landing-pot-2', kind: 'pot', x: 3.2, z: -5.6, loot: 2 },
	],
	spawns: [
		{ id: 'hut-caster', kind: 'caster', x: -7.5, z: 0 },
		{ id: 'path-rusher', kind: 'rusher', x: -3.5, z: 1.5 },
	],
	blockedDoors: ['ferry'],
};

/** Where the ferryman stands at the jetty foot once he is back and the ferry runs (`cleared`). story/ gives him his name and lines (#281). */
export const FERRY_LANDING_WITNESSES: NpcDef[] = [{ id: 'ferryman', role: 'ferryman', x: 3.5, z: -1.8, facing: -Math.PI / 2 }];

/**
 * The ferryman is back and the ferry runs: the ferry door opens, which opens willow-gate's side
 * too, so the south bank loops home. The caster has left his hut. ferrymans-coin keys on this id.
 */
const cleared = deriveState(base, {
	label: 'The ferryman is back and the ferry runs to the willow gate',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['smashed', 'visited', 'time'],
	npcs: FERRY_LANDING_WITNESSES,
	blockedDoors: [],
	spawns: base.spawns.filter((s) => s.id !== 'hut-caster'),
});

/**
 * The river's turn: high water spreads over the landing up to the path, and a deep cut runs
 * down from the north door, so the hut side is a dash from it or a walk round. The ferry
 * stays barred: only the ferryman opens it, and a flood never follows him.
 */
const flooded = deriveState(base, {
	label: 'High water over the landing, and a deep cut by the north door',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	addBlocks: [
		{ id: 'high-shallows', kind: 'water', x: 2.5, z: 0, w: 3.5, d: 16 },
		// Its east edge meets the north doorway's west jamb, so the threshold itself is dry.
		{ id: 'flood-cut', kind: 'gap', x: -1.75, z: -4.5, w: 1.5, d: 7 },
	],
});

/**
 * The ferryman's landing. The ferry back to willow-gate runs from generation 2.
 */
export const ferryLanding: RoomDef = {
	id: 'ferry-landing',
	name: 'room.ferry-landing',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -11 },
	spawn: { x: 0, z: 3 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'mill-race', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'drowned-orchard', toDoor: 'south' },
		{ id: 'ferry', side: 'east', offset: 0, to: 'willow-gate', toDoor: 'ferry' },
	],
	states: { base, cleared, flooded },
};

export const content: RiverRoomContent = {
	prizes: {
		// The first fare the ferry took, left at the landing.
		cleared: [prize('first-fare', 2.5, 2)],
		// Washed up on the path when the water rose.
		flooded: [prize('mooring-wreck', -1.5, 3.5)],
	},
	notes: {
		'note.change.ferry-landing.cleared': 'The ferryman is back at the landing. The ferry runs to the willow gate now.',
		'note.change.ferry-landing.flooded': 'High water at the ferry landing. A deep cut runs down from the north door.',
	},
	places: [
		{ state: 'cleared', key: 'story.place.ferry-landing.cleared', text: 'The ferry runs again. Its door stands open across the jetty.', changedNow: true },
		{ state: 'cleared', key: 'story.place.ferry-landing.cleared-2', text: 'The ferry crosses to the willow gate and back.' },
		{ state: 'flooded', key: 'story.place.ferry-landing.flooded', text: 'The river has risen over the landing, right up to the path.', changedNow: true },
		{ state: 'flooded', key: 'story.place.ferry-landing.flooded-2', text: 'A deep cut runs down beside the north door. Dash it, or go round.' },
	],
};

import { deriveState } from '../derive';
import type { NpcDef, RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The mill stands in the north-west corner, its wheel turned by a race that runs south to the
 * wall. The way through, east door to north door, is open ground with two rushers; the miller's
 * yard west of the race is a detour over its footbridge, with the mill's chest at the back.
 */
const base: RoomStateDef = {
	label: 'Mill race',
	blocks: [
		{ id: 'mill', kind: 'wall', x: -7, z: -5, w: 6, d: 6, h: 3 },
		{ id: 'mill-wheel', kind: 'pillar', x: -3.4, z: -4.2, w: 0.8, d: 2, h: 2.5 },
		{ id: 'mill-pond', kind: 'water', x: -1.5, z: -6, w: 4.5, d: 3.5 },
		// The race, crossed by a footbridge so chasers can follow the heir into the yard (#139).
		{ id: 'race-n', kind: 'gap', x: -3.25, z: -0.225, w: 1.5, d: 5.95 },
		{ id: 'race-bridge', kind: 'plank', x: -3.25, z: 3.5, w: 1.5, d: 1.5 },
		{ id: 'race-s', kind: 'gap', x: -3.25, z: 6.125, w: 1.5, d: 3.75 },
		{ id: 'willow-se', kind: 'tree', x: 8, z: 6, w: 1.4, d: 1.4 },
		{ id: 'willow-ne', kind: 'tree', x: 7.5, z: -5.8, w: 1.4, d: 1.4 },
	],
	props: [
		{ id: 'mill-chest', kind: 'chest', x: -8.5, z: 6.6, loot: 12 },
		{ id: 'flour-crate', kind: 'crate', x: -8.6, z: -0.8, loot: 3 },
		{ id: 'flour-barrel', kind: 'barrel', x: -5, z: -1.2, loot: 4 },
		{ id: 'race-pot-1', kind: 'pot', x: 2, z: 6.2, loot: 2 },
		{ id: 'race-pot-2', kind: 'pot', x: 3, z: 6.8, loot: 2 },
		{ id: 'yard-crate', kind: 'crate', x: 6, z: -3, loot: 3 },
	],
	spawns: [
		// The one real opponent on a first look: with two weak rushers a new heir walked straight through (#792).
		{ id: 'race-rusher-1', kind: 'rusher', x: 3, z: 4.5, firstLook: 'full' },
		{ id: 'race-rusher-2', kind: 'rusher', x: -0.5, z: 1 },
	],
};

/** Where the miller's family stand in the yard, once they have mended it (`cleared`). story/ gives them names and lines (#281). */
export const MILL_RACE_WITNESSES: NpcDef[] = [
	{ id: 'miller', role: 'miller', x: -6, z: 1.5, facing: Math.PI / 2 },
	{ id: 'miller-child', role: 'miller-child', x: -7, z: 4.5, facing: Math.PI / 2 },
];

/**
 * After the heir smashed through, the miller's family set the place right: a second footbridge at
 * the north end of the race, so the yard has two ways in, and new flour crates under the north-east willow.
 */
const cleared = deriveState(base, {
	label: "The miller's family mended the yard and built a second footbridge",
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['smashed', 'time'],
	npcs: MILL_RACE_WITNESSES,
	removeBlocks: ['race-n'],
	addBlocks: [
		{ id: 'race-n-1', kind: 'gap', x: -3.25, z: -2.35, w: 1.5, d: 1.7 },
		{ id: 'race-bridge-n', kind: 'plank', x: -3.25, z: -0.75, w: 1.5, d: 1.5 },
		{ id: 'race-n-2', kind: 'gap', x: -3.25, z: 1.375, w: 1.5, d: 2.75 },
	],
	addProps: [
		{ id: 'crate-willow-1', kind: 'crate', x: 4.5, z: -5.5, loot: 3 },
		{ id: 'crate-willow-2', kind: 'crate', x: 5.4, z: -6.3, loot: 3 },
	],
});

/**
 * The race undercut its bank and the footbridge went with it, so the yard is a dash across now. A
 * cairn stands on the east bank where the bridge was.
 */
const collapsed = deriveState(base, {
	label: 'The race bank gave way and took the footbridge',
	tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
	deeds: ['died', 'fought'],
	from: ['base', 'cleared'],
	removeBlocks: ['race-n', 'race-bridge', 'race-s'],
	addBlocks: [
		{ id: 'race', kind: 'gap', x: -3.25, z: 2.4, w: 1.5, d: 11.2 },
		{ id: 'cairn', kind: 'rubble', x: -1.6, z: 3.5, w: 0.8, d: 0.8, h: 0.7 },
	],
});

/**
 * The mill and the miller's family.
 */
export const millRace: RoomDef = {
	id: 'mill-race',
	name: 'room.mill-race',
	area: 'river',
	size: { width: 20, depth: 16 },
	// The river's first fight, met just after the first seal: at level 1 an extra enemy here killed every slow heir (#611).
	dangerDelay: 1,
	map: { x: -1, y: -10 },
	spawn: { x: 5, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'reed-shallows', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ferry-landing', toDoor: 'south' },
	],
	states: { base, cleared, collapsed },
};

export const content: RiverRoomContent = {
	prizes: {
		// The miller's thanks, left by the new footbridge.
		cleared: [prize('millers-thanks', -0.4, -2.2)],
		// Spilled from the yard when the bank fell.
		collapsed: [prize('bank-spill', 0.5, 5.2)],
	},
	notes: {
		'note.change.mill-race.cleared': "The miller's family mended the mill yard and built a second footbridge.",
		'note.change.mill-race.cleared.smashed': "I smashed up the mill yard. The miller's family mended it, and built a second bridge.",
		'note.change.mill-race.collapsed': 'The bank of the mill race fell in, and the footbridge with it. Dash across.',
		'note.change.mill-race.collapsed.died': 'The mill race bank gave way where I fell. There is a cairn by it now.',
	},
	places: [
		{ state: 'cleared', key: 'story.place.mill-race.cleared', text: 'Fresh planks cross the race. Someone has swept the mill yard.', changedNow: true },
		{ state: 'cleared', key: 'story.place.mill-race.cleared-2', text: "The mill wheel turns, and the miller's yard is tidy." },
		{ state: 'collapsed', key: 'story.place.mill-race.collapsed', text: 'The footbridge is gone, carried off when the race bank fell in.', changedNow: true },
		{ state: 'collapsed', key: 'story.place.mill-race.collapsed-2', text: 'A cairn stands by the race, where the footbridge used to be.' },
	],
};

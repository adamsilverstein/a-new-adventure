import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The toll-keeper's house in the north-west corner, a road east towards the bridge, and the old
 * ford's shallows under the north door. A rusher on the road, by what looks like a wrecked ferry
 * (#570). The ford door is barred from old-ford's side until the water falls or the bridge does.
 */
const base: RoomStateDef = {
	label: 'Toll house',
	blocks: [
		{ id: 'toll-house', kind: 'wall', x: -6.75, z: -5.25, w: 6.5, d: 5.5, h: 3 },
		{ id: 'ford-shallows', kind: 'water', x: 1.5, z: -6.6, w: 6, d: 2.3 },
		// A low fence along the road, open at both ends (#139).
		{ id: 'fence-s', kind: 'rubble', x: 0, z: 5.5, w: 7, d: 0.35, h: 0.7 },
		{ id: 'willow-se', kind: 'tree', x: 8, z: 6, w: 1.4, d: 1.4 },
		{ id: 'willow-sw', kind: 'tree', x: -8.3, z: 6.2, w: 1.4, d: 1.4 },
	],
	props: [
		{ id: 'toll-chest', kind: 'chest', x: -2.6, z: -4, loot: 12 },
		{ id: 'toll-barrel', kind: 'barrel', x: -4.5, z: -1.8, loot: 4 },
		{ id: 'road-crate', kind: 'crate', x: -6.5, z: 4, loot: 3 },
		{ id: 'toll-pot-1', kind: 'pot', x: 2.5, z: 6.5, loot: 2 },
		{ id: 'toll-pot-2', kind: 'pot', x: 3.4, z: 7, loot: 2 },
	],
	spawns: [
		// By the west door, well off the tank: it comes at once and is met first, so the two warnings don't land together (#611).
		{ id: 'toll-rusher-1', kind: 'rusher', x: -4.6, z: 4.8 },
		{ id: 'toll-keelback', kind: 'tank', x: 1.2, z: 3.6 },
	],
};

/**
 * A fight here burned the toll house down to a low shell the heir can walk into, and the road
 * fence with it. The ford door is untouched: only the bridge falling opens it.
 */
const scorched = deriveState(base, {
	label: 'The toll house burned to its walls, and the road fence with it',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	deeds: ['fought'],
	removeBlocks: ['toll-house', 'fence-s'],
	addBlocks: [
		// The shell, low enough to see over; its doorway faces the road.
		{ id: 'ruin-w', kind: 'rubble', x: -9.5, z: -5.25, w: 0.6, d: 5.5, h: 0.9 },
		{ id: 'ruin-s', kind: 'rubble', x: -7.5, z: -2.8, w: 4, d: 0.5, h: 0.9 },
		{ id: 'ruin-e', kind: 'rubble', x: -3.8, z: -6, w: 0.5, d: 3, h: 0.9 },
	],
});

/**
 * The river's turn: the old ford spills over the road, and a deep cut opens by the east door, so
 * the way on to the bridge bends south round it. The ford door keeps its bar.
 */
const flooded = deriveState(base, {
	label: 'The ford has spilled over the road, with a deep cut by the east door',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	removeBlocks: ['ford-shallows'],
	addBlocks: [
		{ id: 'high-ford', kind: 'water', x: 2, z: -5, w: 7, d: 5.5 },
		{ id: 'flood-cut', kind: 'gap', x: 6.5, z: -3.5, w: 1.5, d: 7 },
	],
});

/**
 * The toll-keeper's house on the road to the bridge; the toll itself is paid at the troll's post on ruined-bridge. The old ford is north, shut until the water falls or the bridge does.
 */
export const tollHouse: RoomDef = {
	id: 'toll-house',
	name: 'room.toll-house',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 0, y: -12 },
	spawn: { x: 0, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'drowned-orchard', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'bridge-foot', toDoor: 'west' },
		{ id: 'ford', side: 'north', offset: 0, to: 'old-ford', toDoor: 'south', openedBy: { roomId: 'ruined-bridge', states: ['fallen'] } },
	],
	states: { base, scorched, flooded },
};

export const content: RiverRoomContent = {
	prizes: {
		// The toll-keeper's strongbox, in the ashes.
		scorched: [prize('ash-strongbox', -6.8, -5.2)],
		// Washed up on the road.
		flooded: [prize('ford-wreck', -2, 0.8)],
	},
	notes: {
		'note.change.toll-house.scorched': 'The toll house burned. Only its low walls are left.',
		'note.change.toll-house.scorched.fought': 'I fought at the toll house, and it burned. Only the walls are left.',
		'note.change.toll-house.flooded': 'The ford rose over the road at the toll house. Mind the deep cut by the east door.',
	},
	places: [
		{ state: 'scorched', key: 'story.place.toll-house.scorched', text: 'The toll house is a burned shell. Ash lies over the road.', changedNow: true },
		{ state: 'scorched', key: 'story.place.toll-house.scorched-2', text: 'Charred walls mark where the toll house stood.' },
		{ state: 'flooded', key: 'story.place.toll-house.flooded', text: 'The old ford has spilled over the road.', changedNow: true },
		{ state: 'flooded', key: 'story.place.toll-house.flooded-2', text: 'High water still lies on the road to the bridge.' },
	],
};

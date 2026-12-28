import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The river shrine.
 *
 * The west bank and the north bank are cut off from each other by water, so the way through is
 * across the island: one dash on, one dash off. The shrine stands in the open on the island,
 * where two rushers wait; they can't cross the water, so the heir picks when to dash in.
 */
const base: RoomStateDef = {
	label: 'Heron island',
	blocks: [
		{ id: 'channel-w', kind: 'gap', x: -4.5, z: 0, w: 1.5, d: 16 },
		// Runs into the west channel, so no seam is left where they meet.
		{ id: 'channel-n', kind: 'gap', x: 2.75, z: -4, w: 14.5, d: 1.5 },
		// Nowhere to land at the corner, so no dash leads from bank to bank past the island (#747).
		{ id: 'reeds-nw', kind: 'tree', x: -2.65, z: -6.35, w: 2.1, d: 3.2, h: 1.2 },
		// Between the island and a caster danger puts on the north bank, which nobody on the island can get at. The landing below the door stays open.
		{ id: 'reeds-n', kind: 'tree', x: 5.6, z: -5.1, w: 8.8, d: 0.7, h: 1.2 },
		{ id: 'shore-w', kind: 'water', x: -3.4, z: 2.375, w: 0.7, d: 11.25 },
		{ id: 'shore-n', kind: 'water', x: 3.475, z: -2.9, w: 13.05, d: 0.7 },
		{ id: 'shallows-w', kind: 'water', x: -5.6, z: 0, w: 0.7, d: 16 },
		{ id: 'heron-rocks', kind: 'rubble', x: 7.6, z: -0.6, w: 1.4, d: 1, h: 0.5 },
		{ id: 'willow', kind: 'tree', x: -8.4, z: -6, w: 1.8, d: 1.8 },
	],
	props: [
		{ id: 'shrine', kind: 'shrine', x: 2, z: 2 },
		{ id: 'heron-chest', kind: 'chest', x: 7.6, z: 6.2, loot: 12 },
		{ id: 'bank-pot-1', kind: 'pot', x: -8.4, z: 5.2, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: -7.4, z: 6.2, loot: 2 },
		{ id: 'north-barrel', kind: 'barrel', x: 7.8, z: -6.6, loot: 4 },
	],
	spawns: [
		{ id: 'island-rusher', kind: 'rusher', x: 4.5, z: 4 },
		{ id: 'island-weak', kind: 'weak-rusher', x: 5, z: -0.5 },
	],
};

/**
 * Reeds (visited, time): a reed bed has closed the island's west shore, so the dash on from the
 * west bank lands only at the south end, and the reeds hide a heron's nest. Short of the south
 * wall and the north channel, so rushers chasing round it never wedge (Polish #139).
 */
const overgrown = deriveState(base, {
	label: 'Reeds closed the west shore of the island',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time', 'fought'],
	removeBlocks: ['shore-w'],
	addBlocks: [
		{ id: 'reeds-w', kind: 'tree', x: -3.1, z: 0.4, w: 1.3, d: 7.3, h: 1.2 },
		{ id: 'shore-w-s', kind: 'water', x: -3.4, z: 6.4, w: 0.7, d: 3.2 },
	],
});

/**
 * High water (the river's turn): a new channel cuts the island's east end off, so the heron rocks
 * and the chest stand on their own islet, a dash further on. The rushers keep to what is left.
 */
const flooded = deriveState(base, {
	label: 'High water cut the east end off the island',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	// High water drowns the reed bed too.
	from: ['base', 'overgrown'],
	// From the north channel to the south wall, running into the north channel; the north shore stops either side of it.
	removeBlocks: ['shore-n'],
	addBlocks: [
		{ id: 'shore-n-w', kind: 'water', x: 1.1, z: -2.9, w: 8.3, d: 0.7 },
		{ id: 'shore-n-e', kind: 'water', x: 8.375, z: -2.9, w: 3.25, d: 0.7 },
		{ id: 'flood-channel', kind: 'gap', x: 6, z: 2.375, w: 1.5, d: 11.25 },
		{ id: 'flood-shore', kind: 'water', x: 4.9, z: 2.6, w: 0.7, d: 10.8 },
	],
	spawns: [
		{ id: 'island-rusher', kind: 'rusher', x: 2.5, z: 4.5 },
		{ id: 'island-weak', kind: 'weak-rusher', x: 2.5, z: -0.5 },
	],
});

export const heronIsland: RoomDef = {
	id: 'heron-island',
	name: 'room.heron-island',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -10 },
	spawn: { x: -7.5, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'stepping-stones', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: 0, to: 'fishers-hut', toDoor: 'south' },
	],
	states: { base, overgrown, flooded },
};

export const content: RiverRoomContent = {
	prizes: {
		// In the lee of the reeds.
		overgrown: [prize('heron-nest', -1.2, -1.6)],
		// Washed against the island's south-west corner.
		flooded: [prize('island-wreck', -1.6, 5.8)],
	},
	notes: {
		'note.change.heron-island.overgrown': 'Reeds have closed the west shore of Heron island. Dash over at the south end.',
		'note.change.heron-island.flooded': 'High water cut the east end off Heron island. The chest there is a dash further.',
	},
	places: [
		{ state: 'overgrown', key: 'story.place.heron-island.overgrown', text: "Reeds stand thick along the island's west shore.", changedNow: true },
		{ state: 'overgrown', key: 'story.place.heron-island.overgrown-2', text: "The reed bed still hides the island's west shore." },
		{ state: 'flooded', key: 'story.place.heron-island.flooded', text: 'High water has cut the east end off the island.', changedNow: true },
		{ state: 'flooded', key: 'story.place.heron-island.flooded-2', text: 'The island is smaller now. Its east end stands alone in the river.' },
	],
};

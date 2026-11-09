import type { RoomDef, RoomStateDef } from '../types';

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
	states: { base },
};

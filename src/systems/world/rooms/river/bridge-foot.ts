import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Bridge foot',
	blocks: [
		// The river along the north wall, either side of the bridge's abutment.
		{ id: 'shallows-w', kind: 'water', x: -6, z: -6.6, w: 7, d: 2.3 },
		{ id: 'shallows-e', kind: 'water', x: 6, z: -6.6, w: 7, d: 2.3 },
		{ id: 'abutment-w', kind: 'pillar', x: -1.9, z: -6.9, w: 0.6, d: 1.2, h: 1.2 },
		{ id: 'abutment-e', kind: 'pillar', x: 1.9, z: -6.9, w: 0.6, d: 1.2, h: 1.2 },
		// A cold fire ring where travellers wait their turn at the toll.
		{ id: 'fire-ring', kind: 'rubble', x: -3.5, z: 1.5, w: 1, d: 1, h: 0.25 },
		{ id: 'willow-nw', kind: 'tree', x: -8.2, z: -3.4, w: 1.6, d: 1.6 },
		{ id: 'willow-ne', kind: 'tree', x: 8.2, z: -3.6, w: 1.6, d: 1.6 },
		{ id: 'willow-sw', kind: 'tree', x: -7.8, z: 5.6, w: 1.4, d: 1.4 },
		{ id: 'alder-s', kind: 'tree', x: 1.5, z: 6.4, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'bank-pot-1', kind: 'pot', x: -4.4, z: -4.6, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 3.8, z: -4.4, loot: 2 },
		{ id: 'camp-crate', kind: 'crate', x: -5, z: 2.6, loot: 3 },
		{ id: 'camp-barrel', kind: 'barrel', x: 6.6, z: 2.4, loot: 4 },
		{ id: 'wayfarer-chest', kind: 'chest', x: 7.6, z: 6, loot: 12 },
	],
	spawns: [],
};

/**
 * The calm before the bridge, where the south bank and the islands meet: no fight,
 * a wayfarer's camp and a chest, and the bridge's abutment framing the north door.
 * The open ground east and west of the fire ring is left for the troll's garden and
 * cairn (states, W2-03).
 */
export const bridgeFoot: RoomDef = {
	id: 'bridge-foot',
	name: 'room.bridge-foot',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 1, y: -12 },
	spawn: { x: 0, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'toll-house', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'otter-holt', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ruined-bridge', toDoor: 'south' },
	],
	states: { base },
};

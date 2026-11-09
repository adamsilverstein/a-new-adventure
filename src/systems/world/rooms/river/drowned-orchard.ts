import type { RoomDef, RoomStateDef } from '../types';

/**
 * The river came over the bank and stayed: the west and north of the orchard stand in shallows,
 * rows of apple trees in the water and a midge swarm among them. The way from the south door to
 * the east is dry ground past a sinkhole and a fallen trunk; the orchard's chest is in the flooded
 * south-west corner.
 */
const base: RoomStateDef = {
	label: 'Drowned orchard',
	blocks: [
		{ id: 'flood-w', kind: 'water', x: -4, z: -1, w: 12, d: 13.5 },
		{ id: 'flood-ne', kind: 'water', x: 6, z: -5, w: 8, d: 6 },
		{ id: 'sinkhole', kind: 'gap', x: 5, z: 3, w: 1.6, d: 1.6 },
		{ id: 'fallen-apple', kind: 'rubble', x: -1, z: 3.5, w: 2.4, d: 0.6, h: 0.5 },
		{ id: 'apple-1', kind: 'tree', x: -7.5, z: -5, w: 1.2, d: 1.2 },
		{ id: 'apple-2', kind: 'tree', x: -7.5, z: -1, w: 1.2, d: 1.2 },
		{ id: 'apple-3', kind: 'tree', x: -7.5, z: 3, w: 1.2, d: 1.2 },
		{ id: 'apple-4', kind: 'tree', x: -3.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-5', kind: 'tree', x: -4, z: 0.5, w: 1.2, d: 1.2 },
		{ id: 'apple-6', kind: 'tree', x: 0.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-7', kind: 'tree', x: 4.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-8', kind: 'tree', x: 0.5, z: -1.5, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'orchard-chest', kind: 'chest', x: -8.6, z: 6.2, loot: 12 },
		{ id: 'apple-barrel-1', kind: 'barrel', x: 6.5, z: 5.5, loot: 4 },
		{ id: 'apple-barrel-2', kind: 'barrel', x: 7.4, z: 6.3, loot: 4 },
		{ id: 'orchard-pot', kind: 'pot', x: -5.5, z: -6.8, loot: 2 },
		{ id: 'orchard-crate', kind: 'crate', x: 3, z: -3, loot: 3 },
	],
	// No count: the river's tuning makes it seven (W1-07). About 9.5 m from both arrivals, so the idle cloud stays off the doors.
	spawns: [{ id: 'midges', kind: 'swarm', x: -3, z: -2.5 }],
};

/**
 * An orchard standing in the water, and a midge swarm.
 */
export const drownedOrchard: RoomDef = {
	id: 'drowned-orchard',
	name: 'room.drowned-orchard',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -12 },
	spawn: { x: 1.5, z: 5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ferry-landing', toDoor: 'north' },
		{ id: 'east', side: 'east', offset: 0, to: 'toll-house', toDoor: 'west' },
	],
	states: {
		base,
	},
};

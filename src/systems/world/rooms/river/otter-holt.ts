import type { RoomDef, RoomStateDef } from '../types';

/**
 * Hidden chests in the banks.
 *
 * A high bank runs along the north wall with two holts dug into it, each walled off with a
 * cracked wall: break in for a hidden chest. The east holt is on the near side; the west one,
 * with the lantern moth's chest, is past a dash over the stream and the two rushers there.
 * The east holt's `otter-chest` holds coins only, no item.
 */
const base: RoomStateDef = {
	label: 'Otter holt',
	blocks: [
		{ id: 'bank-w', kind: 'rubble', x: -8.5, z: -6.5, w: 3, d: 3, h: 1.4 },
		{ id: 'bank-mid', kind: 'rubble', x: 0.5, z: -6.5, w: 11, d: 3, h: 1.4 },
		{ id: 'bank-e', kind: 'rubble', x: 9, z: -6.5, w: 2, d: 3, h: 1.4 },
		{ id: 'stream', kind: 'gap', x: 1, z: 1.5, w: 1.5, d: 13 },
		{ id: 'shallows-w', kind: 'water', x: -0.1, z: 1.5, w: 0.7, d: 13 },
		{ id: 'shallows-e', kind: 'water', x: 2.1, z: 1.5, w: 0.7, d: 13 },
	],
	props: [
		{ id: 'holt-wall-w', kind: 'cracked-wall', x: -6, z: -5.2 },
		{ id: 'moth-chest', kind: 'hidden-chest', x: -6, z: -6.9, loot: 15 },
		{ id: 'holt-wall-e', kind: 'cracked-wall', x: 7, z: -5.2 },
		{ id: 'otter-chest', kind: 'hidden-chest', x: 7, z: -6.9, loot: 15 },
		{ id: 'bank-pot-1', kind: 'pot', x: 8.6, z: 5.8, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: -8.4, z: 6.2, loot: 2 },
	],
	spawns: [
		{ id: 'west-rusher', kind: 'rusher', x: -3, z: 4 },
		{ id: 'west-weak', kind: 'weak-rusher', x: -3, z: -3 },
	],
};

export const otterHolt: RoomDef = {
	id: 'otter-holt',
	name: 'room.otter-holt',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -12 },
	spawn: { x: 6, z: 3 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'weir', toDoor: 'west' },
		{ id: 'west', side: 'west', offset: 0, to: 'bridge-foot', toDoor: 'east' },
	],
	states: { base },
};

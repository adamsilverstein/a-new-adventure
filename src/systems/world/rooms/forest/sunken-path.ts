import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Sunken path',
	blocks: [
		// Ditches, open at the east, west, then east end in turn.
		{ id: 'ditch-1', kind: 'gap', x: -1.5, z: 4.5, w: 19, d: 1.5 },
		{ id: 'ditch-2', kind: 'gap', x: 1.5, z: 0, w: 19, d: 1.5 },
		{ id: 'ditch-3', kind: 'gap', x: -1.5, z: -4.5, w: 19, d: 1.5 },
		// Moat round the chest island in the south-west corner (walls and ditch-1 close the other sides).
		// Far enough in that the chest is on screen from the south door.
		{ id: 'moat', kind: 'gap', x: -5.75, z: 7.125, w: 1.5, d: 3.75 },
		// Broken lips on the near side of each ditch, so the edges read.
		{ id: 'lip-1', kind: 'rubble', x: -3.5, z: 5.55, w: 1.2, d: 0.5, h: 0.3 },
		{ id: 'lip-2', kind: 'rubble', x: 4.5, z: 1.05, w: 1.4, d: 0.5, h: 0.3 },
		{ id: 'lip-3', kind: 'rubble', x: -5, z: -3.45, w: 1.2, d: 0.5, h: 0.3 },
		{ id: 'lip-moat', kind: 'rubble', x: -4.7, z: 8.3, w: 0.5, d: 1, h: 0.3 },
		// Roots and trunks along the trail, kept off the middle so the dash line stays clear.
		{ id: 'tree-a1', kind: 'tree', x: 3.5, z: 2.3, w: 1, d: 1 },
		{ id: 'tree-a2', kind: 'tree', x: -4.5, z: 2.2, w: 1, d: 1 },
		{ id: 'tree-b1', kind: 'tree', x: -2.5, z: -2.3, w: 1, d: 1 },
		{ id: 'tree-b2', kind: 'tree', x: 5, z: -2.2, w: 1, d: 1 },
		{ id: 'tree-top-w', kind: 'tree', x: -7, z: -7.4, w: 1.4, d: 1.4 },
		{ id: 'tree-top-e', kind: 'tree', x: 6, z: -7.6, w: 1.2, d: 1.2 },
		{ id: 'tree-start-e', kind: 'tree', x: 6.5, z: 7.6, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'island-chest', kind: 'chest', x: -8, z: 7.2, rotation: Math.PI / 2, loot: 10 },
		// Pots mark the long way round, one at each bend.
		{ id: 'bend-pot-1', kind: 'pot', x: 9.8, z: 6.5, loot: 1 },
		{ id: 'bend-pot-2', kind: 'pot', x: -9.8, z: 2.2, loot: 2 },
		{ id: 'bend-pot-3', kind: 'pot', x: 9.8, z: -2.2, loot: 2 },
		{ id: 'bend-crate', kind: 'crate', x: 9.6, z: -7.6, loot: 3 },
		{ id: 'top-pot', kind: 'pot', x: -3, z: -7.8, loot: 1 },
	],
	spawns: [],
};


/** The stream filled the middle ditch: one dash fewer, and a drifting barrel to smash. */
const flooded = deriveState(base, {
	label: 'The stream filled the middle ditch',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['visited', 'time'],
	removeBlocks: ['ditch-2', 'lip-2'],
	addBlocks: [{ id: 'flood', kind: 'water', x: 1.5, z: 0, w: 19, d: 3 }],
	addProps: [{ id: 'barrel-drift', kind: 'barrel', x: 3, z: 0.4, loot: 4 }],
});

/** The east bend caved in, closing the first walk-round: every heir now dashes at least once. A cairn marks it. */
const collapsed = deriveState(base, {
	label: 'The trail caved in at the east bend',
	tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
	from: ['base', 'flooded'],
	deeds: ['died', 'fought'],
	removeProps: ['bend-pot-1'],
	addBlocks: [
		{ id: 'collapse-bend', kind: 'gap', x: 9.5, z: 4.5, w: 3, d: 1.5 },
		{ id: 'cairn', kind: 'rubble', x: 9.4, z: 6.6, w: 0.8, d: 0.8, h: 0.6 },
	],
});

/**
 * A rest from fighting that asks for dash skill instead. Three 1.5 m ditches
 * cross the sunken trail, each open at alternate ends: walking the S-bend round
 * them is safe but long, dashing straight up the middle takes three clean
 * dashes with 3 m of floor between each to land and set up. Right by the south
 * door a moat cuts off a chest on its own island, so the first dash is optional,
 * low-stakes practice with a reward. No enemies.
 */
export const sunkenPath: RoomDef = {
	id: 'sunken-path',
	name: 'room.sunken-path',
	area: 'forest',
	size: { width: 22, depth: 18 },
	map: { x: 0, y: -4 },
	spawn: { x: 0, z: 7.5 },
	tellBoard: { x: 3, z: 6.8 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'hunter-blind', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'old-shrine', toDoor: 'south' },
	],
	states: {
		base,
		flooded,
		collapsed,
	},
};

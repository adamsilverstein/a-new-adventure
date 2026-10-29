import type { RoomDef } from '../types';

/**
 * Where the village gives way to trees, through the north gate in the back alley. The
 * woodcutters' shortcut ends here, overgrown until a later heir clears it.
 *
 * Teaches: trees are walls and brambles break. A pot trail leads east past one rusher,
 * a bramble hedge hides a cache in the west grove, and the barricaded shortcut sits in
 * a tree-lined lane in view from the gate, so the heir knows it's there to open later.
 */
export const forestEdge: RoomDef = {
	id: 'forest-edge',
	name: 'room.forest-edge',
	area: 'forest',
	size: { width: 24, depth: 16 },
	map: { x: 0, y: -1 },
	spawn: { x: 0, z: 5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'back-alley', toDoor: 'north' },
		{ id: 'east', side: 'east', offset: 0, to: 'bramble-path', toDoor: 'west' },
		{ id: 'shortcut', side: 'north', offset: 0, to: 'woodcutter-camp', toDoor: 'shortcut' },
	],
	states: {
		base: {
			label: 'Forest edge',
			blocks: [
				// The shortcut lane: two stands of trees either side of the north door.
				{ id: 'lane-w', kind: 'tree', x: -3, z: -6.8, w: 2, d: 2.4 },
				{ id: 'lane-e', kind: 'tree', x: 3, z: -6.8, w: 2, d: 2.4 },
				// West grove: a pocket in the north-west corner, open only through the hedge.
				{ id: 'grove-s', kind: 'tree', x: -9.25, z: -2.6, w: 5.5, d: 1.2 },
				{ id: 'grove-e', kind: 'tree', x: -5.9, z: -6.5, w: 1.2, d: 3 },
				// Lone oaks to steer round, and thickets filling the corners; the camera-side ones are low so they never wall off the view.
				{ id: 'oak-1', kind: 'tree', x: -4, z: 2, w: 1.4, d: 1.4 },
				{ id: 'oak-2', kind: 'tree', x: 1.5, z: -3, w: 1.6, d: 1.6 },
				{ id: 'oak-3', kind: 'tree', x: 8, z: 4.5, w: 1.4, d: 1.4 },
				{ id: 'thicket-sw', kind: 'tree', x: -9.5, z: 6, w: 5, d: 4, h: 1.8 },
				{ id: 'thicket-se', kind: 'tree', x: 10, z: 6.5, w: 4, d: 3, h: 1.8 },
				{ id: 'thicket-ne', kind: 'tree', x: 9.5, z: -6.5, w: 5, d: 3 },
			],
			props: [
				// Pot trail from the gate to the east door, a dash-smash chain like the village's.
				{ id: 'trail-1', kind: 'pot', x: 2.5, z: 4, loot: 1 },
				{ id: 'trail-2', kind: 'pot', x: 4.5, z: 3, loot: 1 },
				{ id: 'trail-3', kind: 'pot', x: 6.5, z: 2, loot: 2 },
				{ id: 'trail-4', kind: 'pot', x: 8.5, z: 1.2, loot: 2 },
				// The first brambles: a hedge across the grove's mouth.
				{ id: 'hedge-1', kind: 'bramble', x: -5.9, z: -4.6 },
				{ id: 'hedge-2', kind: 'bramble', x: -5.9, z: -3.7 },
				{ id: 'grove-crate', kind: 'crate', x: -10, z: -6, loot: 4 },
				{ id: 'grove-pot-1', kind: 'pot', x: -8.5, z: -6.6, loot: 3 },
				{ id: 'grove-pot-2', kind: 'pot', x: -10.6, z: -4.2, loot: 3 },
				{ id: 'grove-barrel', kind: 'barrel', x: -8, z: -4.4, loot: 5 },
			],
			spawns: [{ id: 'edge-rusher', kind: 'rusher', x: 6, z: -4.5 }],
			blockedDoors: ['shortcut'],
		},
	},
};

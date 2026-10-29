import type { RoomDef } from './types';

/**
 * Narrow alley behind the market, the link that loops the onboarding back towards home.
 * The forest gate stands straight ahead of the market door, so the way home is a few steps
 * and the gate is in view the moment the heir walks in from either end.
 */
export const backAlley: RoomDef = {
	id: 'back-alley',
	name: 'room.back-alley',
	area: 'village',
	size: { width: 22, depth: 8 },
	map: { x: 0, y: 0 },
	spawn: { x: 9, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'cracked-wall', toDoor: 'west' },
		{ id: 'south', side: 'south', offset: -6, to: 'market-street', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'chapel', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: -6, to: 'forest-edge', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Back alley',
			blocks: [
				// The woodcutter's stack by the gate, and the first tree of the forest leaning over the wall.
				{ id: 'woodpile', kind: 'rubble', x: -3.2, z: -3.25, w: 2, d: 0.9, h: 0.8 },
				{ id: 'gate-tree', kind: 'tree', x: -9.8, z: -3.2, w: 0.7, d: 0.7, h: 4 },
				{ id: 'step', kind: 'platform', x: 6, z: -3, w: 4, d: 1.5, h: 0.4 },
			],
			props: [
				{ id: 'barrel-1', kind: 'barrel', x: 8, z: 3, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: 7, z: 3.2, loot: 3 },
				{ id: 'crate-1', kind: 'crate', x: 1.5, z: -3.2, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: 2.4, z: -3.3, loot: 4 },
				{ id: 'pot-1', kind: 'pot', x: -2, z: 3, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -9, z: 2.8, loot: 2 },
			],
			// Between the cracked-wall door and the gate: the heir earns the forest.
			spawns: [{ id: 'rusher-1', kind: 'rusher', x: 3, z: -1 }],
			// Witness for story/ (#68): the woodcutter's widow by his woodpile, looking at the gate.
			npcs: [{ id: 'widow', role: 'widow', x: -2.6, z: -1.6, facing: -2.1 }],
		},
	},
};

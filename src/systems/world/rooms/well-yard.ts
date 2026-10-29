import type { RoomDef } from './types';

/** Yard round the village well, west of the square. The `flooded` variant lives in variants.ts. */
export const wellYard: RoomDef = {
	id: 'well-yard',
	name: 'room.well-yard',
	area: 'village',
	size: { width: 18, depth: 16 },
	map: { x: -1, y: 2 },
	spawn: { x: 6, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'village', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'chapel', toDoor: 'south' },
		{ id: 'south', side: 'south', offset: 3, to: 'cellar', toDoor: 'north' },
	],
	states: {
		base: {
			label: 'Well yard',
			blocks: [
				{ id: 'well', kind: 'pillar', x: -3, z: -1, w: 2, d: 2, h: 1 },
				{ id: 'trough', kind: 'rubble', x: -6, z: 4, w: 3, d: 0.8, h: 0.6 },
			],
			props: [
				{ id: 'pot-1', kind: 'pot', x: -1.5, z: -2.5, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -4.5, z: 0.5, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: -1.4, z: 0.6, loot: 2 },
				{ id: 'barrel-1', kind: 'barrel', x: -7.5, z: -6.5, loot: 3 },
				{ id: 'crate-1', kind: 'crate', x: 7, z: -6, loot: 4 },
			],
			spawns: [{ id: 'rusher-1', kind: 'rusher', x: -6, z: -4 }],
			// Witness for story/ (#68): a child by the well. Facing is a Y rotation; 0 faces south.
			npcs: [{ id: 'child', role: 'child', x: 2.5, z: -3, facing: -1.2 }],
		},
	},
};

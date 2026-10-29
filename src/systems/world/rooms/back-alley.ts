import type { RoomDef } from './types';

/** Narrow alley behind the market, the link that loops the onboarding back towards home. Its north gate leads into the forest. */
export const backAlley: RoomDef = {
	id: 'back-alley',
	name: 'room.back-alley',
	area: 'village',
	size: { width: 22, depth: 8 },
	map: { x: 0, y: 0 },
	spawn: { x: 9, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'cracked-wall', toDoor: 'west' },
		{ id: 'south', side: 'south', offset: -2, to: 'market-street', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'chapel', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: -9, to: 'forest-edge', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Back alley',
			blocks: [
				{ id: 'woodpile', kind: 'rubble', x: 5, z: -3, w: 3, d: 1.2, h: 1 },
				{ id: 'step', kind: 'platform', x: -6, z: -3, w: 4, d: 1.5, h: 0.4 },
			],
			props: [
				{ id: 'barrel-1', kind: 'barrel', x: 8, z: 3, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: 7, z: 3.2, loot: 3 },
				{ id: 'crate-1', kind: 'crate', x: 1, z: -3, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: 1, z: -2, loot: 4 },
				{ id: 'pot-1', kind: 'pot', x: -2, z: 3, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -9, z: 2.8, loot: 2 },
			],
			spawns: [{ id: 'rusher-1', kind: 'rusher', x: 2.8, z: -1.6 }],
		},
	},
};

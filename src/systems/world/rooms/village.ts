import type { RoomDef } from './types';

/**
 * Greybox village: the family house (bank and inherited chest out front), a
 * cross of streets, and a trail of pots leading east into the onboarding.
 */
export const village: RoomDef = {
	id: 'village',
	name: 'room.village',
	area: 'village',
	size: { width: 36, depth: 26 },
	map: { x: 0, y: 2 },
	// On the family house's doorstep.
	spawn: { x: -11, z: -3 },
	onboarding: 'pots',
	// In the yard, in view from the doorstep at 1280x720.
	tellBoard: { x: -9, z: 1.5 },
	doors: [
		{ id: 'east', side: 'east', offset: 2, to: 'pot-corridor', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 6, to: 'market-street', toDoor: 'south' },
		{ id: 'west', side: 'west', offset: 0, to: 'well-yard', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Village square',
			blocks: [
				// Neighbours' houses frame the streets: north road at x=6, east-west road at z=2.
				{ id: 'house-north', kind: 'wall', x: -1, z: -9.5, w: 6, d: 5, h: 3.5 },
				{ id: 'house-northeast', kind: 'wall', x: 13, z: -8.5, w: 8, d: 7, h: 4 },
				{ id: 'house-southwest', kind: 'wall', x: -12, z: 9, w: 10, d: 6, h: 3.5 },
				{ id: 'house-southeast', kind: 'wall', x: 11, z: 9.5, w: 12, d: 5, h: 3.5 },
				{ id: 'fence', kind: 'rubble', x: -3.5, z: -3.5, w: 0.3, d: 3, h: 0.8 },
			],
			props: [
				{ id: 'house', kind: 'house', x: -11, z: -8 },
				{ id: 'bank', kind: 'bank', x: -7.5, z: -3.8 },
				{ id: 'inherited-chest', kind: 'inherited-chest', x: -14, z: -3.8 },
				// The first pots: a trail from the doorstep towards the east road.
				{ id: 'pot-1', kind: 'pot', x: -6, z: 0, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -3, z: 1.2, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: 0, z: 0.5, loot: 2 },
				{ id: 'pot-4', kind: 'pot', x: 3, z: 0.3, loot: 2 },
				{ id: 'pot-5', kind: 'pot', x: 6, z: 1.2, loot: 3 },
				{ id: 'pot-6', kind: 'pot', x: 9.5, z: 2.6, loot: 2 },
				{ id: 'pot-7', kind: 'pot', x: 13, z: 1.4, loot: 3 },
				{ id: 'pot-8', kind: 'pot', x: 15.5, z: 3, loot: 2 },
				{ id: 'crate-1', kind: 'crate', x: 5, z: -3, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: 6.1, z: -3.6, loot: 4 },
				{ id: 'barrel-1', kind: 'barrel', x: 16, z: -3, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: -16, z: 4.5, loot: 3 },
			],
			spawns: [],
		},
	},
};

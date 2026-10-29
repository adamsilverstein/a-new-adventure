import type { RoomDef } from './types';

/**
 * The village square. The family house faces the camera with the bank and
 * the inherited chest on its doorstep; an old oak marks the middle of the
 * square; the north road runs past a market stall to the market street (and
 * on, through the back alley, to the forest gate); a trail of pots leads east
 * into the onboarding. Neighbours' houses frame the roads.
 */
export const village: RoomDef = {
	id: 'village',
	name: 'room.village',
	area: 'village',
	size: { width: 30, depth: 22 },
	map: { x: 0, y: 2 },
	// On the family house's doorstep.
	spawn: { x: -8.5, z: -3 },
	onboarding: 'pots',
	// In the yard by the doorstep, so the changes read from the first screen of a run.
	tellBoard: { x: -7, z: 0.8 },
	doors: [
		{ id: 'east', side: 'east', offset: 1, to: 'pot-corridor', toDoor: 'west' },
		// The north road, a short walk from the bank: the way to the market and the forest.
		{ id: 'north', side: 'north', offset: -1.5, to: 'market-street', toDoor: 'south' },
		{ id: 'west', side: 'west', offset: 1, to: 'well-yard', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Village square',
			blocks: [
				// The landmark: an old oak in the middle of the square, seen from the doorstep.
				{ id: 'oak', kind: 'tree', x: 2, z: -4.5, w: 1.4, d: 1.4, h: 6.5 },
				// Neighbours' houses frame the roads: the north road at x=-1.5, the east-west road at z=1.
				{ id: 'house-northeast', kind: 'wall', x: 10, z: -8, w: 10, d: 5, h: 3.5 },
				{ id: 'house-southwest', kind: 'wall', x: -10, z: 8, w: 10, d: 5, h: 3.5 },
				{ id: 'house-southeast', kind: 'wall', x: 9, z: 8.5, w: 12, d: 4, h: 3.5 },
				// A market stall by the north road, pointing the way to the market street.
				{ id: 'stall', kind: 'platform', x: 2, z: -9.3, w: 2.6, d: 1.4, h: 0.9 },
			],
			props: [
				{ id: 'house', kind: 'house', x: -8.5, z: -7.5 },
				{ id: 'bank', kind: 'bank', x: -5.4, z: -3.5 },
				{ id: 'inherited-chest', kind: 'inherited-chest', x: -11.6, z: -3.5 },
				// The first pots: a trail from the doorstep along the east road.
				{ id: 'pot-1', kind: 'pot', x: -4.6, z: -0.6, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -3, z: 0.8, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: 0, z: 0.2, loot: 2 },
				{ id: 'pot-4', kind: 'pot', x: 3, z: 0.3, loot: 2 },
				{ id: 'pot-5', kind: 'pot', x: 6, z: 1.4, loot: 3 },
				{ id: 'pot-6', kind: 'pot', x: 8.5, z: 0.4, loot: 2 },
				{ id: 'pot-7', kind: 'pot', x: 10.5, z: 2, loot: 3 },
				{ id: 'pot-8', kind: 'pot', x: 12.5, z: 3, loot: 2 },
				{ id: 'crate-1', kind: 'crate', x: 7, z: -3.2, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: 8.1, z: -3.8, loot: 4 },
				{ id: 'barrel-1', kind: 'barrel', x: 4, z: -9.8, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: -14, z: 4, loot: 3 },
				{ id: 'barrel-3', kind: 'barrel', x: 4, z: -8.8, loot: 3 },
			],
			spawns: [],
			// Witnesses for story/ (#68). Facing is a Y rotation; 0 faces south, towards the camera.
			npcs: [
				// Under the oak, looking towards the family's door.
				{ id: 'elder', role: 'elder', x: 0.3, z: -2.2, facing: -1.6 },
				// Between the south houses, watching the square.
				{ id: 'child', role: 'child', x: -1.5, z: 5, facing: Math.PI },
			],
		},
	},
};

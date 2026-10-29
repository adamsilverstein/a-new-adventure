import type { RoomDef } from './types';

/**
 * The market street north of the square: stalls stacked with crates and barrels, the dash-smash toybox.
 * One straight road from the square to the back alley, so the walk home from the forest is short.
 */
export const marketStreet: RoomDef = {
	id: 'market-street',
	name: 'room.market-street',
	area: 'village',
	size: { width: 14, depth: 20 },
	map: { x: 0, y: 1 },
	spawn: { x: 0, z: 8 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'village', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'back-alley', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Market street',
			blocks: [
				{ id: 'stall-w1', kind: 'platform', x: -5.5, z: -5, w: 2, d: 4, h: 1 },
				{ id: 'stall-w2', kind: 'platform', x: -5.5, z: 3, w: 2, d: 4, h: 1 },
				{ id: 'stall-e1', kind: 'platform', x: 5.5, z: -5, w: 2, d: 4, h: 1 },
				// Shop front; the `opened-wall` variant knocks it down to reveal the back room.
				{ id: 'shop-front', kind: 'wall', x: 4.5, z: 4, w: 0.5, d: 6, h: 3 },
			],
			props: [
				{ id: 'crate-1', kind: 'crate', x: -3.5, z: -6, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: -3.5, z: -4.9, loot: 4 },
				{ id: 'crate-3', kind: 'crate', x: 3.5, z: -5, loot: 4 },
				{ id: 'barrel-1', kind: 'barrel', x: -3.4, z: 2, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: -3.4, z: 3.2, loot: 3 },
				{ id: 'barrel-3', kind: 'barrel', x: -3.4, z: 4.4, loot: 3 },
				{ id: 'pot-1', kind: 'pot', x: 1.5, z: -1, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: -1, z: -2.5, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: 2, z: 6.5, loot: 2 },
			],
			spawns: [{ id: 'rusher-1', kind: 'rusher', x: 2, z: -2 }],
			// Witness for story/ (#68): the shopkeeper between the west stalls, facing the street.
			npcs: [{ id: 'shopkeeper', role: 'shopkeeper', x: -5.6, z: -0.8, facing: Math.PI / 2 }],
		},
	},
};

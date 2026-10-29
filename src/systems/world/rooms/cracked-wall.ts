import type { RoomDef } from './types';

/**
 * Onboarding beat 4: a divider wall across the storehouse with one cracked section facing the
 * camera; the hidden chest shows over the wall behind it, inviting the smash.
 */
export const crackedWall: RoomDef = {
	id: 'cracked-wall',
	name: 'room.cracked-wall',
	area: 'village',
	size: { width: 16, depth: 14 },
	map: { x: 1, y: 0 },
	spawn: { x: -2, z: 4 },
	onboarding: 'cracked-wall',
	doors: [
		{ id: 'south', side: 'south', offset: -4, to: 'dash-gap', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 2.5, to: 'back-alley', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Cracked wall',
			blocks: [
				// Divider at z=-2 with a 3 m cracked section in the middle. Low enough that the chest shows over it.
				{ id: 'divider-w', kind: 'wall', x: -4.75, z: -2, w: 6.5, d: 0.6, h: 2.8 },
				{ id: 'divider-e', kind: 'wall', x: 4.75, z: -2, w: 6.5, d: 0.6, h: 2.8 },
			],
			props: [
				{ id: 'cracked', kind: 'cracked-wall', x: 0, z: -2 },
				{ id: 'hidden-chest', kind: 'hidden-chest', x: 0, z: -5.5, loot: 15 },
				{ id: 'alcove-pot-1', kind: 'pot', x: -4, z: -5, loot: 2 },
				{ id: 'alcove-pot-2', kind: 'pot', x: 4, z: -5, loot: 2 },
				{ id: 'crate-1', kind: 'crate', x: 6, z: 4.5, loot: 3 },
				{ id: 'crate-2', kind: 'crate', x: 5, z: 5.2, loot: 3 },
				{ id: 'pot-1', kind: 'pot', x: 5, z: 0.5, loot: 2 },
			],
			spawns: [],
		},
	},
};

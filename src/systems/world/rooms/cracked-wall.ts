import type { RoomDef } from './types';

/** Onboarding beat 4: a divider wall with one cracked section; the hidden chest is behind it. */
export const crackedWall: RoomDef = {
	id: 'cracked-wall',
	name: 'room.cracked-wall',
	area: 'village',
	size: { width: 16, depth: 14 },
	map: { x: 1, y: 0 },
	spawn: { x: -4, z: 4 },
	onboarding: 'cracked-wall',
	doors: [
		{ id: 'south', side: 'south', offset: -4, to: 'dash-gap', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: -3, to: 'back-alley', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Cracked wall',
			blocks: [
				// Divider at x=4 with a 3 m cracked section in the middle.
				{ id: 'divider-n', kind: 'wall', x: 4, z: -4.25, w: 0.6, d: 5.5 },
				{ id: 'divider-s', kind: 'wall', x: 4, z: 4.25, w: 0.6, d: 5.5 },
			],
			props: [
				{ id: 'cracked', kind: 'cracked-wall', x: 4, z: 0, rotation: Math.PI / 2 },
				{ id: 'hidden-chest', kind: 'hidden-chest', x: 6.5, z: 0, rotation: -Math.PI / 2, loot: 15 },
				{ id: 'alcove-pot-1', kind: 'pot', x: 6.5, z: -4, loot: 2 },
				{ id: 'alcove-pot-2', kind: 'pot', x: 6.5, z: 4, loot: 2 },
				{ id: 'crate-1', kind: 'crate', x: -6, z: -5, loot: 3 },
				{ id: 'crate-2', kind: 'crate', x: -5, z: -5.4, loot: 3 },
				{ id: 'pot-1', kind: 'pot', x: 0, z: -5, loot: 2 },
			],
			spawns: [],
		},
	},
};

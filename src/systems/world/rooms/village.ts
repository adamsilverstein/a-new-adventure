import type { RoomDef } from './types';

/** Greybox village square: family house with the bank and inherited chest, first pots. */
export const village: RoomDef = {
	id: 'village',
	name: 'room.village',
	area: 'village',
	size: { width: 24, depth: 18 },
	spawn: { x: 0, z: 2 },
	onboarding: 'pots',
	doors: [{ id: 'east', side: 'east', offset: 0, to: 'pot-corridor', toDoor: 'west' }],
	states: {
		base: {
			label: 'Village square',
			blocks: [{ kind: 'wall', x: -6, z: -6, w: 8, d: 4, h: 4 }],
			props: [
				{ id: 'house', kind: 'house', x: -6, z: -6 },
				{ id: 'bank', kind: 'bank', x: -3, z: -3.5 },
				{ id: 'inherited-chest', kind: 'inherited-chest', x: -8, z: -3.5 },
				{ id: 'pot-1', kind: 'pot', x: 3, z: 0, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: 4, z: 1.2, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: 3.4, z: 2.6, loot: 3 },
				{ id: 'crate-1', kind: 'crate', x: 7, z: -4, loot: 4 },
			],
			spawns: [],
		},
	},
};

import type { RoomDef } from '../types';

/**
 * Dash gaps over the water, stone to stone.
 *
 * A stub from the M3a contracts (#264): set B's room work (#268) lays out its base.
 */
export const steppingStones: RoomDef = {
	id: 'stepping-stones',
	name: 'room.stepping-stones',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -10 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'willow-gate', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'heron-island', toDoor: 'west' },
	],
	states: {
		base: {
			label: 'Stepping stones',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

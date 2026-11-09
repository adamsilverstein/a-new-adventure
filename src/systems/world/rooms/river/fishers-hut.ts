import type { RoomDef } from '../types';

/**
 * The fisher child, and the kingfisher feather.
 *
 * A stub from the M3a contracts (#264): set B's room work (#268) lays out its base.
 */
export const fishersHut: RoomDef = {
	id: 'fishers-hut',
	name: 'room.fishers-hut',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -11 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'heron-island', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'weir', toDoor: 'south' },
	],
	states: {
		base: {
			label: "Fisher's hut",
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

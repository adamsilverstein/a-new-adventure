import type { RoomDef } from '../types';

/**
 * Crossfire over the weir.
 *
 * A stub from the M3a contracts (#264): set B's room work (#268) lays out its base.
 */
export const weir: RoomDef = {
	id: 'weir',
	name: 'room.weir',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -12 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'fishers-hut', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'otter-holt', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Weir',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

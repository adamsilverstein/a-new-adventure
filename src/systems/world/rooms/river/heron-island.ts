import type { RoomDef } from '../types';

/**
 * The river shrine.
 *
 * A stub from the M3a contracts (#264): set B's room work (#268) lays out its base.
 */
export const heronIsland: RoomDef = {
	id: 'heron-island',
	name: 'room.heron-island',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -10 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'stepping-stones', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: 0, to: 'fishers-hut', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Heron island',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

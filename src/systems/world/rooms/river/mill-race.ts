import type { RoomDef } from '../types';

/**
 * The mill and the miller's family.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const millRace: RoomDef = {
	id: 'mill-race',
	name: 'room.mill-race',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -10 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'reed-shallows', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ferry-landing', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Mill race',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

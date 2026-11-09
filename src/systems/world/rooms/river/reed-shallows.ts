import type { RoomDef } from '../types';

/**
 * Reeds over shallow water, and the first perched casters.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const reedShallows: RoomDef = {
	id: 'reed-shallows',
	name: 'room.reed-shallows',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 0, y: -10 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'willow-gate', toDoor: 'west' },
		{ id: 'west', side: 'west', offset: 0, to: 'mill-race', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Reed shallows',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

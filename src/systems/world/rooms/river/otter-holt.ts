import type { RoomDef } from '../types';

/**
 * Hidden chests in the banks.
 *
 * A stub from the M3a contracts (#264): set B's room work (#268) lays out its base.
 */
export const otterHolt: RoomDef = {
	id: 'otter-holt',
	name: 'room.otter-holt',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -12 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'weir', toDoor: 'west' },
		{ id: 'west', side: 'west', offset: 0, to: 'bridge-foot', toDoor: 'east' },
	],
	states: {
		base: {
			label: 'Otter holt',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

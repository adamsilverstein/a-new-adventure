import type { RoomDef } from '../types';

/**
 * The troll's bridge. Its deck is the fight's arena.
 *
 * A stub from the M3a contracts (#264): set C's room work (#269) lays out its base.
 */
export const ruinedBridge: RoomDef = {
	id: 'ruined-bridge',
	name: 'room.ruined-bridge',
	area: 'river',
	size: { width: 14, depth: 26 },
	map: { x: 1, y: -13 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'bridge-foot', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'river-seal', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Ruined bridge',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

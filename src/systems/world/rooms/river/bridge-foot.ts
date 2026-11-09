import type { RoomDef } from '../types';

/**
 * The calm before the bridge, where the south bank and the islands meet.
 *
 * A stub from the M3a contracts (#264): set C's room work (#269) lays out its base.
 */
export const bridgeFoot: RoomDef = {
	id: 'bridge-foot',
	name: 'room.bridge-foot',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 1, y: -12 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'toll-house', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'otter-holt', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ruined-bridge', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Bridge foot',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

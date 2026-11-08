import type { RoomDef } from '../types';

/**
 * An orchard standing in the water, and a midge swarm.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const drownedOrchard: RoomDef = {
	id: 'drowned-orchard',
	name: 'room.drowned-orchard',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -12 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ferry-landing', toDoor: 'north' },
		{ id: 'east', side: 'east', offset: 0, to: 'toll-house', toDoor: 'west' },
	],
	states: {
		base: {
			label: 'Drowned orchard',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

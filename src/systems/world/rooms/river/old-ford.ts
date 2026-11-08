import type { RoomDef } from '../types';

/**
 * The long way round to the seal, guarded by perched casters.
 *
 * A stub from the M3a contracts (#264): set C's room work (#269) lays out its base.
 */
export const oldFord: RoomDef = {
	id: 'old-ford',
	name: 'room.old-ford',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 0, y: -13 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'toll-house', toDoor: 'ford' },
		{ id: 'north', side: 'north', offset: 0, to: 'river-seal', toDoor: 'west' },
	],
	states: {
		base: {
			label: 'Old ford',
			blocks: [],
			props: [],
			spawns: [],
			blockedDoors: ['south'],
		},
	},
};

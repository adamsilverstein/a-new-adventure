import type { RoomDef } from '../types';

/**
 * Where the swarm is introduced.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const swarmHive: RoomDef = {
	id: 'swarm-hive',
	name: 'room.swarm-hive',
	area: 'forest',
	size: { width: 22, depth: 22 },
	map: { x: 2, y: -4 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'fallen-oak', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'mushroom-ring', toDoor: 'south' },
	],
	states: {
		base: { label: 'Swarm hive', blocks: [], props: [], spawns: [] },
	},
};

import type { RoomDef } from '../types';

/**
 * A rotten log across the clearing hides a chest.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const fallenOak: RoomDef = {
	id: 'fallen-oak',
	name: 'room.fallen-oak',
	area: 'forest',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -3 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'woodcutter-camp', toDoor: 'north-east' },
		{ id: 'north', side: 'north', offset: 0, to: 'swarm-hive', toDoor: 'south' },
	],
	states: {
		base: { label: 'Fallen oak', blocks: [], props: [], spawns: [] },
	},
};

import type { RoomDef } from '../types';

/**
 * The forest shrine: one stackable item each generation.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const mushroomRing: RoomDef = {
	id: 'mushroom-ring',
	name: 'room.mushroom-ring',
	area: 'forest',
	size: { width: 20, depth: 20 },
	map: { x: 2, y: -5 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'swarm-hive', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'thorn-maze', toDoor: 'south-east' },
	],
	states: {
		base: { label: 'Mushroom ring', blocks: [], props: [], spawns: [] },
	},
};

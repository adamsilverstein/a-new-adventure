import type { RoomDef } from '../types';

/**
 * A maze of gaps in a sunken trail.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const sunkenPath: RoomDef = {
	id: 'sunken-path',
	name: 'room.sunken-path',
	area: 'forest',
	size: { width: 22, depth: 18 },
	map: { x: 0, y: -4 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'hunter-blind', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'old-shrine', toDoor: 'south' },
	],
	states: {
		base: { label: 'Sunken path', blocks: [], props: [], spawns: [] },
	},
};

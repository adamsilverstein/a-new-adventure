import type { RoomDef } from '../types';

/**
 * Where the two branches meet.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const thornMaze: RoomDef = {
	id: 'thorn-maze',
	name: 'room.thorn-maze',
	area: 'forest',
	size: { width: 26, depth: 24 },
	map: { x: 1, y: -6 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south-east', side: 'south', offset: 4, to: 'mushroom-ring', toDoor: 'north' },
		{ id: 'south-west', side: 'south', offset: -4, to: 'old-shrine', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'stag-approach', toDoor: 'south' },
	],
	states: {
		base: { label: 'Thorn maze', blocks: [], props: [], spawns: [] },
	},
};

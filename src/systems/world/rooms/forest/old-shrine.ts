import type { RoomDef } from '../types';

/**
 * The family stash: the grandfather's chest.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const oldShrine: RoomDef = {
	id: 'old-shrine',
	name: 'room.old-shrine',
	area: 'forest',
	size: { width: 18, depth: 16 },
	map: { x: 0, y: -5 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'sunken-path', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'thorn-maze', toDoor: 'south-west' },
	],
	states: {
		base: { label: 'Old shrine', blocks: [], props: [], spawns: [] },
	},
};

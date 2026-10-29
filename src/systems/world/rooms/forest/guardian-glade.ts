import type { RoomDef } from '../types';

/**
 * Home of the forest seal guardian.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const guardianGlade: RoomDef = {
	id: 'guardian-glade',
	name: 'room.guardian-glade',
	area: 'forest',
	size: { width: 30, depth: 26 },
	map: { x: 1, y: -8 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'stag-approach', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'seal-stone', toDoor: 'south' },
	],
	states: {
		base: { label: 'Guardian glade', blocks: [], props: [], spawns: [] },
	},
};

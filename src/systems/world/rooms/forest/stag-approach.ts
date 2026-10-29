import type { RoomDef } from '../types';

/**
 * The calm before the guardian.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const stagApproach: RoomDef = {
	id: 'stag-approach',
	name: 'room.stag-approach',
	area: 'forest',
	size: { width: 16, depth: 24 },
	map: { x: 1, y: -7 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'thorn-maze', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'guardian-glade', toDoor: 'south' },
	],
	states: {
		base: { label: 'Stag approach', blocks: [], props: [], spawns: [] },
	},
};

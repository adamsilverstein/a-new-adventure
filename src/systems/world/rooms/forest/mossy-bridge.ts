import type { RoomDef } from '../types';

/**
 * A broken bridge over a stream, crossed in dashes.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const mossyBridge: RoomDef = {
	id: 'mossy-bridge',
	name: 'room.mossy-bridge',
	area: 'forest',
	size: { width: 24, depth: 14 },
	map: { x: 2, y: -2 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ember-hollow', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'woodcutter-camp', toDoor: 'east' },
	],
	states: {
		base: { label: 'Mossy bridge', blocks: [], props: [], spawns: [] },
	},
};

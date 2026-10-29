import type { RoomDef } from '../types';

/**
 * A narrow way choked with brambles.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const bramblePath: RoomDef = {
	id: 'bramble-path',
	name: 'room.bramble-path',
	area: 'forest',
	size: { width: 22, depth: 12 },
	map: { x: 1, y: -1 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'forest-edge', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'ember-hollow', toDoor: 'west' },
	],
	states: {
		base: { label: 'Bramble path', blocks: [], props: [], spawns: [] },
	},
};

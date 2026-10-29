import type { RoomDef } from '../types';

/**
 * Where the village gives way to trees, through the north gate in the back alley. The
 * woodcutters' shortcut ends here, overgrown until a later heir clears it.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const forestEdge: RoomDef = {
	id: 'forest-edge',
	name: 'room.forest-edge',
	area: 'forest',
	size: { width: 24, depth: 16 },
	map: { x: 0, y: -1 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'back-alley', toDoor: 'north' },
		{ id: 'east', side: 'east', offset: 0, to: 'bramble-path', toDoor: 'west' },
		{ id: 'shortcut', side: 'north', offset: 0, to: 'woodcutter-camp', toDoor: 'shortcut' },
	],
	states: {
		base: { label: 'Forest edge', blocks: [], props: [], spawns: [], blockedDoors: ['shortcut'] },
	},
};

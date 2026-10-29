import type { RoomDef } from '../types';

/**
 * Casters in the trees.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const hunterBlind: RoomDef = {
	id: 'hunter-blind',
	name: 'room.hunter-blind',
	area: 'forest',
	size: { width: 24, depth: 16 },
	map: { x: 0, y: -3 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'woodcutter-camp', toDoor: 'north-west' },
		{ id: 'north', side: 'north', offset: 0, to: 'sunken-path', toDoor: 'south' },
	],
	states: {
		base: { label: 'Hunter\'s blind', blocks: [], props: [], spawns: [] },
	},
};

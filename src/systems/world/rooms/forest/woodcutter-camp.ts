import type { RoomDef } from '../types';

/**
 * The fork: branch A north-east past the fallen oak, branch B north-west past the hunter's
 * blind. Its south path is the shortcut home, blocked until the woodcutters clear it.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const woodcutterCamp: RoomDef = {
	id: 'woodcutter-camp',
	name: 'room.woodcutter-camp',
	area: 'forest',
	size: { width: 26, depth: 20 },
	map: { x: 1, y: -2 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'mossy-bridge', toDoor: 'west' },
		{ id: 'shortcut', side: 'south', offset: 0, to: 'forest-edge', toDoor: 'shortcut' },
		{ id: 'north-east', side: 'north', offset: 4, to: 'fallen-oak', toDoor: 'south' },
		{ id: 'north-west', side: 'north', offset: -4, to: 'hunter-blind', toDoor: 'south' },
	],
	states: {
		base: { label: 'Woodcutter camp', blocks: [], props: [], spawns: [], blockedDoors: ['shortcut'] },
	},
};

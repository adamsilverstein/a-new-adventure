import type { RoomDef } from '../types';

/**
 * The forest seal.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const sealStone: RoomDef = {
	id: 'seal-stone',
	name: 'room.seal-stone',
	area: 'forest',
	size: { width: 16, depth: 16 },
	map: { x: 1, y: -9 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'guardian-glade', toDoor: 'north' },
	],
	states: {
		base: { label: 'Seal stone', blocks: [], props: [], spawns: [] },
	},
};

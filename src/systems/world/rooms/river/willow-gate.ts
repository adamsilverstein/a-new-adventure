import type { RoomDef } from '../types';

/**
 * First sight of the river, through the door beside the forest seal. The south bank goes west, the islands east, and the ferry crosses north once it runs.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const willowGate: RoomDef = {
	id: 'willow-gate',
	name: 'room.willow-gate',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 1, y: -10 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'seal-stone', toDoor: 'river', sealedBy: 'seal-stone' },
		{ id: 'west', side: 'west', offset: 0, to: 'reed-shallows', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'stepping-stones', toDoor: 'west' },
		{ id: 'ferry', side: 'north', offset: -5, to: 'ferry-landing', toDoor: 'ferry' },
	],
	states: {
		base: {
			label: 'Willow gate',
			blocks: [],
			props: [],
			spawns: [],
			blockedDoors: ['ferry'],
		},
	},
};

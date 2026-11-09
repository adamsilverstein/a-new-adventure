import type { RoomDef } from '../types';

/**
 * The ferryman's landing. The ferry back to willow-gate runs from generation 2.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const ferryLanding: RoomDef = {
	id: 'ferry-landing',
	name: 'room.ferry-landing',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -11 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'mill-race', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'drowned-orchard', toDoor: 'south' },
		{ id: 'ferry', side: 'east', offset: 0, to: 'willow-gate', toDoor: 'ferry' },
	],
	states: {
		base: {
			label: 'Ferry landing',
			blocks: [],
			props: [],
			spawns: [],
			blockedDoors: ['ferry'],
		},
	},
};

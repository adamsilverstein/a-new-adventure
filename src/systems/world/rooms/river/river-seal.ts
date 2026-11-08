import type { RoomDef } from '../types';

/**
 * The river seal, with the castle's portcullis shut beyond it.
 *
 * A stub from the M3a contracts (#264): set C's room work (#269) lays out its base.
 */
export const riverSeal: RoomDef = {
	id: 'river-seal',
	name: 'room.river-seal',
	area: 'river',
	size: { width: 16, depth: 16 },
	map: { x: 1, y: -14 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ruined-bridge', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'old-ford', toDoor: 'north' },
	],
	states: {
		base: {
			label: 'River seal',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

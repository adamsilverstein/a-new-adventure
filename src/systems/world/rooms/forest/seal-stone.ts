import type { RoomDef } from '../types';

/**
 * The forest seal, the end of the slice (guardian/, #65 and #71). A dead end on
 * purpose: one door, one aisle of low stones from it straight to the seal, two
 * tall stones and a still pool behind it to frame the seal-break cinematic.
 * Nothing to fight or smash on the way, so the only thing to do here is the seal.
 */
export const sealStone: RoomDef = {
	id: 'seal-stone',
	name: 'room.seal-stone',
	area: 'forest',
	size: { width: 16, depth: 16 },
	map: { x: 1, y: -9 },
	spawn: { x: 0, z: 6.5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'guardian-glade', toDoor: 'north' },
	],
	states: {
		base: {
			label: 'Seal stone',
			blocks: [
				// The aisle.
				{ id: 'aisle-w1', kind: 'rubble', x: -2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
				{ id: 'aisle-e1', kind: 'rubble', x: 2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
				{ id: 'aisle-w2', kind: 'rubble', x: -2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
				{ id: 'aisle-e2', kind: 'rubble', x: 2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
				// Framing behind the seal.
				{ id: 'stone-w', kind: 'pillar', x: -3.2, z: -3.4, w: 0.9, d: 0.9, h: 3 },
				{ id: 'stone-e', kind: 'pillar', x: 3.2, z: -3.4, w: 0.9, d: 0.9, h: 3 },
				{ id: 'pool', kind: 'water', x: 0, z: -5.6, w: 9, d: 2.4 },
				{ id: 'tree-nw', kind: 'tree', x: -6, z: -6, w: 1.4, d: 1.4 },
				{ id: 'tree-ne', kind: 'tree', x: 6, z: -6, w: 1.4, d: 1.4 },
				{ id: 'tree-w', kind: 'tree', x: -6.2, z: 1.5, w: 1.2, d: 1.2 },
				{ id: 'tree-e', kind: 'tree', x: 6.2, z: 2.5, w: 1.2, d: 1.2 },
			],
			props: [{ id: 'seal-stone', kind: 'seal-stone', x: 0, z: -2 }],
			spawns: [],
		},
	},
};

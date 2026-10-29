import type { RoomDef } from '../types';

/**
 * The Old Stag's arena (guardian/, #65). A ring of trees, radius 9.5 round the
 * centre, frames an open floor with nothing inside 6 m of the guardian's spawn,
 * room to circle, dash and watch it kneel. The ring is broken by a wide lane to
 * each door: north to the seal, south back the way the heir came. The south lane
 * is the walk-away exit for sparing, marked by a pair of stones at its mouth so
 * it reads from the middle of the fight. The guardian stands at the centre, at
 * the top of the screen as the heir walks in. No other enemies.
 */
export const guardianGlade: RoomDef = {
	id: 'guardian-glade',
	name: 'room.guardian-glade',
	area: 'forest',
	size: { width: 30, depth: 26 },
	map: { x: 1, y: -8 },
	spawn: { x: 0, z: 11.5 },
	tellBoard: { x: 3.2, z: 10.6 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'stag-approach', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'seal-stone', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Guardian glade',
			blocks: [
				// Tree ring, every 30 degrees except where the two lanes cross it.
				{ id: 'ring-e', kind: 'tree', x: 9.5, z: 0, w: 1.4, d: 1.4 },
				{ id: 'ring-ese', kind: 'tree', x: 8.2, z: 4.75, w: 1.4, d: 1.4 },
				{ id: 'ring-sse', kind: 'tree', x: 4.75, z: 8.2, w: 1.4, d: 1.4 },
				{ id: 'ring-ssw', kind: 'tree', x: -4.75, z: 8.2, w: 1.4, d: 1.4 },
				{ id: 'ring-wsw', kind: 'tree', x: -8.2, z: 4.75, w: 1.4, d: 1.4 },
				{ id: 'ring-w', kind: 'tree', x: -9.5, z: 0, w: 1.4, d: 1.4 },
				{ id: 'ring-wnw', kind: 'tree', x: -8.2, z: -4.75, w: 1.4, d: 1.4 },
				{ id: 'ring-nnw', kind: 'tree', x: -4.75, z: -8.2, w: 1.4, d: 1.4 },
				{ id: 'ring-nne', kind: 'tree', x: 4.75, z: -8.2, w: 1.4, d: 1.4 },
				{ id: 'ring-ene', kind: 'tree', x: 8.2, z: -4.75, w: 1.4, d: 1.4 },
				// Stones at the mouth of each lane; the south pair marks the way out.
				{ id: 'lane-s-w', kind: 'rubble', x: -2.2, z: 6.8, w: 0.8, d: 0.8, h: 0.6 },
				{ id: 'lane-s-e', kind: 'rubble', x: 2.2, z: 6.8, w: 0.8, d: 0.8, h: 0.6 },
				{ id: 'lane-n-w', kind: 'pillar', x: -2.2, z: -9.5, w: 0.8, d: 0.8, h: 2.2 },
				{ id: 'lane-n-e', kind: 'pillar', x: 2.2, z: -9.5, w: 0.8, d: 0.8, h: 2.2 },
				// Old forest beyond the ring.
				{ id: 'wood-nw', kind: 'tree', x: -12.5, z: -10, w: 1.6, d: 1.6 },
				{ id: 'wood-ne', kind: 'tree', x: 12.4, z: -9.6, w: 1.6, d: 1.6 },
				{ id: 'wood-sw', kind: 'tree', x: -12.6, z: 9.8, w: 1.6, d: 1.6 },
				{ id: 'wood-se', kind: 'tree', x: 12, z: 10.4, w: 1.6, d: 1.6 },
				{ id: 'wood-w', kind: 'tree', x: -13, z: 2, w: 1.4, d: 1.4 },
				{ id: 'wood-e', kind: 'tree', x: 13, z: -2.5, w: 1.4, d: 1.4 },
			],
			props: [
				{ id: 'pot-sw', kind: 'pot', x: -10.8, z: 11.2, loot: 2 },
				{ id: 'pot-se', kind: 'pot', x: 10.2, z: 11.6, loot: 2 },
				{ id: 'crate-ne', kind: 'crate', x: 13, z: -11.4, loot: 3 },
			],
			spawns: [{ id: 'old-stag', kind: 'guardian', x: 0, z: 0 }],
		},
	},
};

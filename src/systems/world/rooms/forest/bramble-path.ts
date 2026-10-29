import type { PropDef, RoomDef } from '../types';

/**
 * A narrow way choked with brambles.
 *
 * Tests a route choice in sight of both doors: a tree line splits the way, the open north
 * lane has two rushers, the south lane is three bramble hedges to dash-smash through with
 * a chest between them. Ember burns the hedges later.
 */
export const bramblePath: RoomDef = {
	id: 'bramble-path',
	name: 'room.bramble-path',
	area: 'forest',
	size: { width: 22, depth: 12 },
	map: { x: 1, y: -1 },
	spawn: { x: -8, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'forest-edge', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'ember-hollow', toDoor: 'west' },
	],
	states: {
		base: {
			label: 'Bramble path',
			blocks: [
				// The divider, a low hedge of undergrowth: both doors open onto its ends, and the camera sees over it into both lanes.
				{ id: 'divider', kind: 'tree', x: 0, z: -1, w: 12, d: 1.4, h: 1.2 },
				{ id: 'lane-oak', kind: 'tree', x: -2.5, z: -4.8, w: 1.2, d: 1.2 },
			],
			props: [
				// Three hedges wall to divider across the south lane.
				...hedge('w', -4),
				...hedge('m', 0),
				...hedge('e', 4),
				{ id: 'thicket-chest', kind: 'chest', x: 2, z: 3.2, loot: 12 },
				{ id: 'pot-w', kind: 'pot', x: -8, z: -4.5, loot: 2 },
				{ id: 'pot-e', kind: 'pot', x: 8.5, z: 4.5, loot: 2 },
				{ id: 'crate-e', kind: 'crate', x: 9.5, z: -4.6, loot: 3 },
			],
			// Out of aggro range from the west door, so the heir can pick a lane first.
			spawns: [
				{ id: 'lane-rusher-1', kind: 'rusher', x: 1, z: -4 },
				{ id: 'lane-rusher-2', kind: 'rusher', x: 4, z: -3.5 },
			],
		},
	},
};

/** Seven brambles at 0.9 m from the divider to the south wall, a few carrying a coin. */
function hedge(tag: string, x: number): PropDef[] {
	return [0.3, 1.2, 2.1, 3, 3.9, 4.8, 5.7].map((z, i) => ({ id: `hedge-${tag}-${i}`, kind: 'bramble', x, z, ...(i % 3 === 1 ? { loot: 1 } : {}) }));
}

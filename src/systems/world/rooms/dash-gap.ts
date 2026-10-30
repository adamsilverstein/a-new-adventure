import type { RoomDef } from './types';

/** Onboarding beat 3: a 1.5 m gap across the whole room. Walking in drops you back; a dash clears it. */
export const dashGap: RoomDef = {
	id: 'dash-gap',
	name: 'room.dash-gap',
	area: 'village',
	size: { width: 20, depth: 12 },
	map: { x: 1, y: 1 },
	spawn: { x: -7, z: 0 },
	onboarding: 'dash-gap',
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'pot-corridor', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: 6, to: 'cracked-wall', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Dash gap',
			blocks: [
				{ id: 'gap', kind: 'gap', x: 0, z: 0, w: 1.5, d: 12 },
				// Broken lip on the near side, so the edge reads.
				{ id: 'lip-1', kind: 'rubble', x: -1.15, z: -4, w: 0.6, d: 1.2, h: 0.3 },
				{ id: 'lip-2', kind: 'rubble', x: -1.15, z: 3.5, w: 0.6, d: 1.5, h: 0.3 },
			],
			props: [
				// Bait on the far side.
				{ id: 'pot-far-1', kind: 'pot', x: 3, z: -1, loot: 3 },
				{ id: 'pot-far-2', kind: 'pot', x: 3.6, z: 1.2, loot: 3 },
				{ id: 'crate-far', kind: 'crate', x: 7, z: 3.5, loot: 5 },
				{ id: 'pot-near', kind: 'pot', x: -6, z: -4, loot: 1 },
			],
			spawns: [],
		},
	},
};

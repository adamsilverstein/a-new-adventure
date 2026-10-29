import type { RoomDef } from './types';

/** Onboarding beat 2: a corridor walled off by a row of pots, then one weak enemy. */
export const potCorridor: RoomDef = {
	id: 'pot-corridor',
	name: 'room.pot-corridor',
	area: 'village',
	size: { width: 22, depth: 6 },
	map: { x: 1, y: 2 },
	spawn: { x: -9, z: 0 },
	onboarding: 'pot-corridor',
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'village', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'dash-gap', toDoor: 'west' },
	],
	states: {
		base: {
			label: 'Pot corridor',
			blocks: [
				{ id: 'pillar-n', kind: 'pillar', x: 3, z: -2.4, w: 1, d: 1, h: 3 },
				{ id: 'pillar-s', kind: 'pillar', x: 3, z: 2.4, w: 1, d: 1, h: 3 },
			],
			props: [
				// Lining the walls.
				{ id: 'pot-a', kind: 'pot', x: -7, z: -2.4, loot: 1 },
				{ id: 'pot-b', kind: 'pot', x: -6, z: 2.4, loot: 1 },
				{ id: 'pot-c', kind: 'pot', x: -5, z: -2.4, loot: 1 },
				// A wall of pots across the corridor: the only way on is through.
				{ id: 'pot-row-1', kind: 'pot', x: -2, z: -2.5, loot: 1 },
				{ id: 'pot-row-2', kind: 'pot', x: -2, z: -1.5, loot: 1 },
				{ id: 'pot-row-3', kind: 'pot', x: -2, z: -0.5, loot: 2 },
				{ id: 'pot-row-4', kind: 'pot', x: -2, z: 0.5, loot: 2 },
				{ id: 'pot-row-5', kind: 'pot', x: -2, z: 1.5, loot: 1 },
				{ id: 'pot-row-6', kind: 'pot', x: -2, z: 2.5, loot: 1 },
				{ id: 'crate-a', kind: 'crate', x: 9, z: -2, loot: 4 },
			],
			spawns: [{ id: 'weak-1', kind: 'weak-rusher', x: 2.5, z: 0 }],
		},
	},
};

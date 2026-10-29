import type { RoomDef } from './types';

/** A corridor of pots with one weak enemy. Example of a per-generation state with a door tell. */
export const potCorridor: RoomDef = {
	id: 'pot-corridor',
	name: 'room.pot-corridor',
	area: 'village',
	size: { width: 20, depth: 8 },
	spawn: { x: -8, z: 0 },
	onboarding: 'pot-corridor',
	doors: [{ id: 'west', side: 'west', offset: 0, to: 'village', toDoor: 'east' }],
	states: {
		base: {
			label: 'Pot corridor',
			blocks: [],
			props: [
				{ id: 'pot-a', kind: 'pot', x: -4, z: -2, loot: 2 },
				{ id: 'pot-b', kind: 'pot', x: -2, z: 2, loot: 2 },
				{ id: 'pot-c', kind: 'pot', x: 0, z: -2, loot: 2 },
				{ id: 'pot-d', kind: 'pot', x: 2, z: 2, loot: 2 },
			],
			spawns: [{ id: 'weak-1', kind: 'weak-rusher', x: 6, z: 0 }],
		},
		collapsed: {
			label: 'Floor collapsed down the middle',
			tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
			blocks: [
				{ kind: 'gap', x: 0, z: 0, w: 4, d: 8 },
				{ kind: 'rubble', x: -3, z: 3, w: 1.5, d: 1 },
			],
			props: [
				{ id: 'pot-a', kind: 'pot', x: -4, z: -2, loot: 2 },
				{ id: 'pot-d', kind: 'pot', x: 4, z: 2, loot: 3 },
			],
			spawns: [{ id: 'weak-1', kind: 'weak-rusher', x: 7, z: 0 }],
		},
	},
};

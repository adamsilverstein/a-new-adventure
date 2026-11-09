import type { NpcDef, RoomDef, RoomStateDef } from '../types';

/**
 * The mill stands in the north-west corner, its wheel turned by a race that runs south to the
 * wall. The way through, east door to north door, is open ground with two rushers; the miller's
 * yard west of the race is a detour over its footbridge, with the mill's chest at the back.
 */
const base: RoomStateDef = {
	label: 'Mill race',
	blocks: [
		{ id: 'mill', kind: 'wall', x: -7, z: -5, w: 6, d: 6, h: 3 },
		{ id: 'mill-wheel', kind: 'pillar', x: -3.4, z: -4.2, w: 0.8, d: 2, h: 2.5 },
		{ id: 'mill-pond', kind: 'water', x: -1.5, z: -6, w: 4.5, d: 3.5 },
		// The race, crossed by a footbridge so chasers can follow the heir into the yard (#139).
		{ id: 'race-n', kind: 'gap', x: -3.25, z: -0.225, w: 1.5, d: 5.95 },
		{ id: 'race-bridge', kind: 'plank', x: -3.25, z: 3.5, w: 1.5, d: 1.5 },
		{ id: 'race-s', kind: 'gap', x: -3.25, z: 6.125, w: 1.5, d: 3.75 },
		{ id: 'willow-se', kind: 'tree', x: 8, z: 6, w: 1.4, d: 1.4 },
		{ id: 'willow-ne', kind: 'tree', x: 7.5, z: -5.8, w: 1.4, d: 1.4 },
	],
	props: [
		{ id: 'mill-chest', kind: 'chest', x: -8.5, z: 6.6, loot: 12 },
		{ id: 'flour-crate', kind: 'crate', x: -8.6, z: -0.8, loot: 3 },
		{ id: 'flour-barrel', kind: 'barrel', x: -5, z: -1.2, loot: 4 },
		{ id: 'race-pot-1', kind: 'pot', x: 2, z: 6.2, loot: 2 },
		{ id: 'race-pot-2', kind: 'pot', x: 3, z: 6.8, loot: 2 },
		{ id: 'yard-crate', kind: 'crate', x: 6, z: -3, loot: 3 },
	],
	spawns: [
		{ id: 'race-rusher-1', kind: 'rusher', x: 3, z: 4.5 },
		{ id: 'race-rusher-2', kind: 'rusher', x: -0.5, z: 1 },
	],
};

/**
 * Where the miller's family stand in the yard. Not in `npcs` yet: the river witnesses (W2-07, #281)
 * add them with their names and lines, and W2-01 picks the states they stand in.
 */
export const MILL_RACE_WITNESSES: NpcDef[] = [
	{ id: 'miller', role: 'miller', x: -6, z: 1.5, facing: Math.PI / 2 },
	{ id: 'miller-child', role: 'miller-child', x: -7, z: 4.5, facing: Math.PI / 2 },
];

/**
 * The mill and the miller's family.
 */
export const millRace: RoomDef = {
	id: 'mill-race',
	name: 'room.mill-race',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -10 },
	spawn: { x: 5, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'reed-shallows', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ferry-landing', toDoor: 'south' },
	],
	states: {
		base,
	},
};

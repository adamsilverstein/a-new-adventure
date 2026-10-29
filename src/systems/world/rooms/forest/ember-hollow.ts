import type { RoomDef } from '../types';

/**
 * A sheltered hollow with the chest that holds the Ember charm, the first spell, about 10%
 * into the forest.
 * Stub from #50: the base layout is filled in by the forest room teams.
 */
export const emberHollow: RoomDef = {
	id: 'ember-hollow',
	name: 'room.ember-hollow',
	area: 'forest',
	size: { width: 20, depth: 18 },
	map: { x: 2, y: -1 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'bramble-path', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: 0, to: 'mossy-bridge', toDoor: 'south' },
	],
	states: {
		base: { label: 'Ember hollow', blocks: [], props: [], spawns: [] },
	},
};

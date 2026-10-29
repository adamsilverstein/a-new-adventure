import type { RoomDef } from '../types';

/**
 * A sheltered hollow with the chest that holds the Ember charm, the first spell, about 10%
 * into the forest.
 *
 * Teaches the first spell: the chest sits in a hollow facing the camera, calm and in view
 * from the west door. Two rushers wait by the north exit, out of aggro range until the heir
 * heads for it, and brambles block that exit and a pot cache, so Ember gets tried at once.
 */
export const emberHollow: RoomDef = {
	id: 'ember-hollow',
	name: 'room.ember-hollow',
	area: 'forest',
	size: { width: 20, depth: 18 },
	map: { x: 2, y: -1 },
	spawn: { x: -6, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'bramble-path', toDoor: 'east' },
		{ id: 'north', side: 'north', offset: 0, to: 'mossy-bridge', toDoor: 'south' },
	],
	states: {
		base: {
			label: 'Ember hollow',
			blocks: [
				// The hollow: trees on three sides, open to the south and low at the sides so the camera sees in.
				{ id: 'hollow-n', kind: 'tree', x: -4, z: 2.6, w: 5, d: 1.2 },
				{ id: 'hollow-w', kind: 'tree', x: -6.9, z: 4.6, w: 1.2, d: 3.2, h: 1.8 },
				{ id: 'hollow-e', kind: 'tree', x: -1.1, z: 4.6, w: 1.2, d: 3.2, h: 1.8 },
				// A narrow lane to the north door.
				{ id: 'gate-w', kind: 'tree', x: -3, z: -7.5, w: 4, d: 3 },
				{ id: 'gate-e', kind: 'tree', x: 3, z: -7.5, w: 4, d: 3 },
				// The north-east cache, walled by trees and closed by a bramble row.
				{ id: 'cache-w', kind: 'tree', x: 5, z: -7, w: 1.2, d: 4 },
				{ id: 'oak-se', kind: 'tree', x: 6, z: 6, w: 1.6, d: 1.6, h: 1.8 },
			],
			props: [
				{ id: 'ember-chest', kind: 'chest', x: -4, z: 4.6, loot: 5 },
				{ id: 'mouth-pot-1', kind: 'pot', x: -6, z: 7.5, loot: 1 },
				{ id: 'mouth-pot-2', kind: 'pot', x: -2, z: 7.6, loot: 1 },
				{ id: 'gate-bramble-1', kind: 'bramble', x: -0.5, z: -6.3 },
				{ id: 'gate-bramble-2', kind: 'bramble', x: 0.5, z: -6.3 },
				...[6.1, 7, 7.9, 8.8, 9.6].map((x, i) => ({ id: `cache-bramble-${i}`, kind: 'bramble' as const, x, z: -4.6 })),
				{ id: 'cache-pot-1', kind: 'pot', x: 6.5, z: -7.5, loot: 3 },
				{ id: 'cache-pot-2', kind: 'pot', x: 8.8, z: -7.8, loot: 3 },
				{ id: 'cache-barrel', kind: 'barrel', x: 8, z: -6, loot: 5 },
			],
			spawns: [
				{ id: 'hollow-rusher-1', kind: 'rusher', x: 4, z: -2 },
				{ id: 'hollow-rusher-2', kind: 'rusher', x: 6, z: 1 },
			],
		},
	},
};

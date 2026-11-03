import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

/**
 * A sheltered hollow with the chest that holds the Ember charm, the first spell, about 10%
 * into the forest.
 *
 * Teaches the first spell: the chest sits in a hollow facing the camera, calm and in view
 * from the west door. Two rushers wait by the north exit, out of aggro range until the heir
 * heads for it, and brambles block that exit and a pot cache, so Ember gets tried at once.
 */
const base: RoomStateDef = {
	label: 'Ember hollow',
	blocks: [
		// The hollow: trees on three sides, open to the south and low at the sides so the camera sees in.
		{ id: 'hollow-n', kind: 'tree', x: -4, z: 2.6, w: 5, d: 1.2 },
		// Waist-high, so the camera reads the open south mouth past them (#215).
		{ id: 'hollow-w', kind: 'tree', x: -6.9, z: 4.6, w: 1.2, d: 3.2, h: 1.1 },
		{ id: 'hollow-e', kind: 'tree', x: -1.1, z: 4.6, w: 1.2, d: 3.2, h: 1.1 },
		// A narrow lane to the north door.
		{ id: 'gate-w', kind: 'tree', x: -3, z: -7.5, w: 4, d: 3 },
		{ id: 'gate-e', kind: 'tree', x: 3, z: -7.5, w: 4, d: 3 },
		// The north-east cache, walled by trees and closed by a bramble row.
		{ id: 'cache-w', kind: 'tree', x: 5, z: -7, w: 1.2, d: 4 },
		{ id: 'oak-se', kind: 'tree', x: 6, z: 6, w: 1.6, d: 1.6, h: 1.8 },
	],
	props: [
		// Glints like a detour prize: no playtester found Ember without it (#215).
		{ id: 'ember-chest', kind: 'chest', x: -4, z: 4.6, loot: 5, glint: true },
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
};

/** Someone cut the brambles back and stacked the wood: the exit and the cache stand open. */
const cleared = deriveState(base, {
	label: 'The brambles were cut back and stacked',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['smashed', 'visited'],
	removeProps: ['gate-bramble-1', 'gate-bramble-2', 'cache-bramble-0', 'cache-bramble-1', 'cache-bramble-2', 'cache-bramble-3', 'cache-bramble-4'],
	addProps: [
		{ id: 'cut-crate-1', kind: 'crate', x: 2.6, z: -4.6, loot: 3 },
		{ id: 'cut-crate-2', kind: 'crate', x: 3.6, z: -4.4, loot: 3 },
	],
});

/** The floor sank across the middle where an heir fell, with a cairn at its foot. Go round, or dash it. */
const collapsed = deriveState(base, {
	label: 'The hollow floor sank, and a cairn stands by it',
	tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
	deeds: ['died', 'fought', 'time'],
	addBlocks: [
		{ id: 'sinkhole', kind: 'gap', x: 2, z: 1, w: 1.5, d: 8 },
		{ id: 'cairn', kind: 'rubble', x: 0.6, z: 6.4, w: 0.8, d: 0.8, h: 0.7 },
	],
	addProps: [{ id: 'sink-pot', kind: 'pot', x: 3.6, z: 4.6, loot: 3 }],
});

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
	states: { base, cleared, collapsed },
};

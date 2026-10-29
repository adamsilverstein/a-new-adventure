import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

/**
 * Where the swarm is introduced.
 *
 * Tests the swarm on open ground: one swarm of six boils out of a hollow tree in the middle
 * of a clearing ringed with pots, so a dash-smash chain clears pots and swarm together and
 * the ring trees give something to kite round. A bramble-sealed nook in the south-west
 * corner holds a cache for heirs who look.
 */
const base: RoomStateDef = {
	label: 'Swarm hive',
	blocks: [
		{ id: 'hive', kind: 'tree', x: 0, z: -1, w: 2.4, d: 2.4, h: 4 },
		{ id: 'ring-nw', kind: 'tree', x: -6, z: -6, w: 1.6, d: 1.6 },
		{ id: 'ring-ne', kind: 'tree', x: 6, z: -6, w: 1.6, d: 1.6 },
		{ id: 'ring-sw', kind: 'tree', x: -6.5, z: 3.5, w: 1.6, d: 1.6 },
		{ id: 'ring-se', kind: 'tree', x: 6.5, z: 4, w: 1.6, d: 1.6 },
		{ id: 'thicket-nw', kind: 'tree', x: -9, z: -9, w: 4, d: 4 },
		{ id: 'thicket-ne', kind: 'tree', x: 9, z: -9, w: 4, d: 4 },
		{ id: 'thicket-se', kind: 'tree', x: 9, z: 9, w: 4, d: 4, h: 1.8 },
		// The nook's roof of trees; brambles close its east side.
		{ id: 'nook-n', kind: 'tree', x: -9, z: 5.4, w: 4, d: 1.2, h: 1.8 },
	],
	props: [
		// Pots round the hive, so dashing through the swarm smashes them too.
		{ id: 'hive-pot-1', kind: 'pot', x: 3.2, z: -1, loot: 1 },
		{ id: 'hive-pot-2', kind: 'pot', x: -3.2, z: -1, loot: 1 },
		{ id: 'hive-pot-3', kind: 'pot', x: 2.3, z: 1.3, loot: 2 },
		{ id: 'hive-pot-4', kind: 'pot', x: -2.3, z: 1.3, loot: 2 },
		{ id: 'hive-pot-5', kind: 'pot', x: 0, z: 2.2, loot: 1 },
		{ id: 'hive-pot-6', kind: 'pot', x: -2.3, z: -3.3, loot: 1 },
		...[6.5, 7.4, 8.3, 9.2, 10.1].map((z, i) => ({ id: `nook-bramble-${i}`, kind: 'bramble' as const, x: -6.6, z })),
		{ id: 'nook-barrel', kind: 'barrel', x: -9.5, z: 8.5, loot: 8 },
		{ id: 'nook-pot-1', kind: 'pot', x: -8, z: 10, loot: 3 },
		{ id: 'nook-pot-2', kind: 'pot', x: -10, z: 7, loot: 3 },
		{ id: 'east-crate', kind: 'crate', x: 10, z: 0, loot: 3 },
	],
	// About 7.8 m from the north arrival, so the swarm's 1.4 m idle spread stays well clear of the door.
	spawns: [{ id: 'hive-swarm', kind: 'swarm', x: 3.5, z: -2.5, count: 6 }],
};

/** A fight burned the hive tree out and the nook's brambles with it; a smaller swarm and a rusher are left. */
const scorched = deriveState(base, {
	label: 'The hive tree burned out',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	deeds: ['fought'],
	removeBlocks: ['hive'],
	removeProps: ['nook-bramble-0', 'nook-bramble-1', 'nook-bramble-2', 'nook-bramble-3', 'nook-bramble-4'],
	addBlocks: [{ id: 'hive-stump', kind: 'rubble', x: 0, z: -1, w: 1.6, d: 1.6, h: 0.6 }],
	spawns: [
		{ id: 'hive-swarm', kind: 'swarm', x: 3.5, z: -2.5, count: 4 },
		{ id: 'ash-rusher', kind: 'rusher', x: -5, z: -4 },
	],
});

/** A second hive grew west of the first and brambles crept round the clearing: two swarms. */
const overgrown = deriveState(base, {
	label: 'A second hive grew, and brambles closed in',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['died', 'visited', 'time'],
	addBlocks: [{ id: 'hive-2', kind: 'tree', x: -5, z: -1, w: 1.8, d: 1.8, h: 3.5 }],
	addProps: [-3.6, -2.7, -1.8, 1.8, 2.7, 3.6].map((x, i) => ({ id: `creep-${i}`, kind: 'bramble' as const, x, z: 4, ...(i % 2 ? { loot: 1 } : {}) })),
	spawns: [
		{ id: 'hive-swarm', kind: 'swarm', x: 3.5, z: -2.5, count: 6 },
		{ id: 'hive-2-swarm', kind: 'swarm', x: -5.5, z: -4, count: 4 },
	],
});

export const swarmHive: RoomDef = {
	id: 'swarm-hive',
	name: 'room.swarm-hive',
	area: 'forest',
	size: { width: 22, depth: 22 },
	map: { x: 2, y: -4 },
	spawn: { x: 0, z: 8 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'fallen-oak', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'mushroom-ring', toDoor: 'south' },
	],
	states: { base, scorched, overgrown },
};

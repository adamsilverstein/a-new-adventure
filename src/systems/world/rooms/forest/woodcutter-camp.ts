import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

/**
 * The fork: branch A north-east past the fallen oak, branch B north-west past the hunter's
 * blind. Its south path is the shortcut home, blocked until the woodcutters clear it.
 *
 * Tests the first real fight and the route choice: three rushers hold the camp round its
 * fire, with crates and barrels to smash between swings. A stand of trees splits the two
 * north doors so the fork reads at a glance, and a felled log plus the barricade show the
 * shortcut home is there but shut.
 */
const base: RoomStateDef = {
	label: 'Woodcutter camp',
	blocks: [
		// The fork between the north doors.
		{ id: 'fork', kind: 'tree', x: 0, z: -7.5, w: 2.4, d: 5 },
		// Felled across the shortcut; a cleared state removes it with the barricade.
		{ id: 'felled-log', kind: 'tree', x: 0, z: 7, w: 6, d: 1.2, h: 1.2 },
		{ id: 'campfire', kind: 'rubble', x: 0, z: 0.5, w: 1.2, d: 1.2, h: 0.3 },
		{ id: 'tent-w', kind: 'pillar', x: -6, z: -2.5, w: 2.6, d: 2.2, h: 2 },
		{ id: 'tent-e', kind: 'pillar', x: 6, z: -3, w: 2.6, d: 2.2, h: 2 },
		{ id: 'bench', kind: 'platform', x: -2.2, z: 2.4, w: 1.8, d: 0.5, h: 0.4 },
		{ id: 'thicket-sw', kind: 'tree', x: -10.5, z: 8, w: 5, d: 4, h: 1.8 },
		{ id: 'oak-nw', kind: 'tree', x: -9, z: -6, w: 1.6, d: 1.6 },
		{ id: 'oak-ne', kind: 'tree', x: 9, z: -6.5, w: 1.6, d: 1.6 },
	],
	props: [
		// The woodpile: a stack of crates on the west side.
		{ id: 'pile-1', kind: 'crate', x: -10, z: 2.5, loot: 3 },
		{ id: 'pile-2', kind: 'crate', x: -9, z: 2.6, loot: 3 },
		{ id: 'pile-3', kind: 'crate', x: -10.1, z: 3.5, loot: 3 },
		{ id: 'pile-4', kind: 'crate', x: -9.1, z: 3.6, loot: 3 },
		{ id: 'pile-5', kind: 'crate', x: -10, z: 4.6, loot: 4 },
		{ id: 'tent-barrel-w', kind: 'barrel', x: -4.3, z: -3.6, loot: 3 },
		{ id: 'tent-barrel-e', kind: 'barrel', x: 7.7, z: -1.4, loot: 3 },
		{ id: 'fire-pot', kind: 'pot', x: 1.3, z: 1.6, loot: 2 },
		// Stores by the east door.
		{ id: 'store-barrel', kind: 'barrel', x: 11.5, z: 8, loot: 6 },
		{ id: 'store-crate-1', kind: 'crate', x: 9.8, z: 8.2, loot: 3 },
		{ id: 'store-crate-2', kind: 'crate', x: 10.8, z: 6.6, loot: 3 },
	],
	spawns: [
		{ id: 'camp-rusher-1', kind: 'rusher', x: -3, z: -1 },
		{ id: 'camp-rusher-2', kind: 'rusher', x: 3, z: -1 },
		{ id: 'camp-rusher-3', kind: 'rusher', x: -6, z: 2 },
	],
	blockedDoors: ['shortcut'],
};

/**
 * The woodcutters cut the felled log away and moved into the camp: the shortcut home to
 * forest-edge is open from both sides, and the camp is quiet. Whatever the heir did here,
 * this is what follows, so the shortcut opens the first time the camp changes.
 */
const cleared = deriveState(base, {
	label: 'The woodcutters cleared the path home and moved in',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['died', 'smashed', 'fought', 'visited', 'time'],
	removeBlocks: ['felled-log'],
	addBlocks: [{ id: 'log-stump', kind: 'rubble', x: -3.6, z: 7, w: 0.8, d: 0.8, h: 0.5 }],
	addProps: [
		{ id: 'cut-crate-1', kind: 'crate', x: 3.8, z: 7.6, loot: 3 },
		{ id: 'cut-crate-2', kind: 'crate', x: 4.8, z: 7.8, loot: 3 },
	],
	blockedDoors: [],
	spawns: [],
	npcs: [
		{ id: 'woodcutter-1', role: 'woodcutter', x: -1.6, z: 3.6, facing: Math.PI },
		{ id: 'woodcutter-2', role: 'woodcutter', x: 2.6, z: 5.6, facing: -Math.PI / 2 },
	],
});

/** A fire swept the camp: tents to ash, the woodcutters gone, rushers back. The path home stays cut. */
const scorched = deriveState(cleared, {
	label: 'Fire swept the camp and the woodcutters fled',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	from: ['cleared'],
	deeds: ['fought', 'died'],
	removeBlocks: ['tent-w', 'tent-e'],
	addBlocks: [
		{ id: 'tent-ash-w', kind: 'rubble', x: -6, z: -2.5, w: 2.2, d: 1.8, h: 0.3 },
		{ id: 'tent-ash-e', kind: 'rubble', x: 6, z: -3, w: 2.2, d: 1.8, h: 0.3 },
	],
	spawns: [
		{ id: 'camp-rusher-1', kind: 'rusher', x: -3, z: -1 },
		{ id: 'camp-rusher-2', kind: 'rusher', x: 3, z: -1 },
	],
	npcs: [],
});

export const woodcutterCamp: RoomDef = {
	id: 'woodcutter-camp',
	name: 'room.woodcutter-camp',
	area: 'forest',
	size: { width: 26, depth: 20 },
	map: { x: 1, y: -2 },
	spawn: { x: 10, z: 0 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'mossy-bridge', toDoor: 'west' },
		{ id: 'shortcut', side: 'south', offset: 0, to: 'forest-edge', toDoor: 'shortcut' },
		{ id: 'north-east', side: 'north', offset: 4, to: 'fallen-oak', toDoor: 'south' },
		{ id: 'north-west', side: 'north', offset: -4, to: 'hunter-blind', toDoor: 'south' },
	],
	states: { base, cleared, scorched },
};

import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Stag approach',
	blocks: [
		// The avenue: pairs of trunks, closer together the further north.
		{ id: 'avenue-1w', kind: 'tree', x: -4.5, z: 6.5, w: 1, d: 1 },
		{ id: 'avenue-1e', kind: 'tree', x: 4.5, z: 6, w: 1, d: 1 },
		{ id: 'avenue-2w', kind: 'tree', x: -4, z: -2.5, w: 1.1, d: 1.1 },
		{ id: 'avenue-2e', kind: 'tree', x: 4, z: -3, w: 1.1, d: 1.1 },
		{ id: 'avenue-3w', kind: 'tree', x: -3.4, z: -6.5, w: 1.2, d: 1.2 },
		{ id: 'avenue-3e', kind: 'tree', x: 3.4, z: -6.8, w: 1.2, d: 1.2 },
		{ id: 'avenue-4w', kind: 'tree', x: -2.8, z: -9.6, w: 1.3, d: 1.3 },
		{ id: 'avenue-4e', kind: 'tree', x: 2.8, z: -9.8, w: 1.3, d: 1.3 },
		// Undergrowth outside the avenue.
		{ id: 'tree-out-1', kind: 'tree', x: -6.6, z: 2.5, w: 1.2, d: 1.2 },
		{ id: 'tree-out-2', kind: 'tree', x: 6.6, z: -5, w: 1.2, d: 1.2 },
		{ id: 'tree-out-3', kind: 'tree', x: -6.6, z: -9, w: 1.2, d: 1.2 },
		{ id: 'tree-out-4', kind: 'tree', x: 6.4, z: 9.8, w: 1.2, d: 1.2 },
		// A fallen log across the west half of the trail, its end short of the line from door to door.
		{ id: 'fallen-log', kind: 'rubble', x: -2.6, z: 3.6, w: 4, d: 0.7, h: 0.5 },
		// A shallow stream to wade (visual only).
		{ id: 'stream', kind: 'water', x: 0, z: 0.5, w: 16, d: 2.2 },
	],
	props: [
		{ id: 'bank-pot-1', kind: 'pot', x: -5.5, z: 2.2, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 5.6, z: -1.4, loot: 2 },
		{ id: 'log-pot', kind: 'pot', x: -4.9, z: 4.4, loot: 1 },
		{ id: 'crate-north', kind: 'crate', x: -5.8, z: -7.4, loot: 3 },
	],
	spawns: [],
};


/** A great tree fell across the avenue where an heir fell; the path squeezes past its east end. Still no enemies. */
const fallen = deriveState(base, {
	label: 'A great tree fell across the avenue',
	// Not `barricaded`: that reads as a shut door, and this is the only way on to the guardian.
	tell: { kind: 'overgrown', label: 'tell.fallen-tree' },
	deeds: ['died', 'time'],
	removeBlocks: ['avenue-2w'],
	addBlocks: [
		{ id: 'great-trunk', kind: 'rubble', x: -3, z: -2.5, w: 10, d: 1, h: 0.9 },
		{ id: 'root-ball', kind: 'rubble', x: -7, z: -3.6, w: 1.8, d: 1.6, h: 1.2 },
		{ id: 'crown', kind: 'rubble', x: 1.4, z: -1.5, w: 1.4, d: 1.2, h: 0.7 },
	],
});

/** The fallen trunk dammed the stream into a pond to wade. */
const flooded = deriveState(fallen, {
	label: 'The fallen tree dammed the stream',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	from: ['fallen'],
	minGeneration: 3,
	deeds: ['visited', 'time'],
	removeBlocks: ['stream'],
	addBlocks: [{ id: 'pond', kind: 'water', x: 0, z: 2.2, w: 16, d: 7 }],
	addProps: [{ id: 'pond-barrel', kind: 'barrel', x: 5.4, z: 4.6, loot: 4 }],
});

/**
 * The calm before the guardian: no enemies, a few pots, a stream to wade. An
 * avenue of old trees narrows towards the north door, so the long walk itself
 * says something big is ahead and the heir arrives at the glade on full
 * attention rather than mid-fight. A fallen log nudges the path off the
 * centre line once, so it reads as a trail rather than a corridor.
 */
export const stagApproach: RoomDef = {
	id: 'stag-approach',
	name: 'room.stag-approach',
	area: 'forest',
	size: { width: 16, depth: 24 },
	map: { x: 1, y: -7 },
	spawn: { x: 0, z: 10.5 },
	tellBoard: { x: 2.5, z: 9.2 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'thorn-maze', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'guardian-glade', toDoor: 'south' },
	],
	states: {
		base,
		fallen,
		flooded,
	},
};

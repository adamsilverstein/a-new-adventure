import type { RoomDef, RoomStateDef } from '../types';

/**
 * Two willows arch over the path in from the seal, and the river runs along the north wall.
 * A deep channel cuts the far bank off; the jetty across it is the ferry's, barred until it runs.
 * One rusher on the bank, so the first river room is a gentle fight.
 */
const base: RoomStateDef = {
	label: 'Willow gate',
	blocks: [
		// The river: shallows on the far bank, a deep channel, and shallows on this side.
		{ id: 'far-bank', kind: 'water', x: 0, z: -7, w: 20, d: 2 },
		{ id: 'channel-w', kind: 'gap', x: -7.9, z: -5.25, w: 4.2, d: 1.5 },
		{ id: 'channel-e', kind: 'gap', x: 2.9, z: -5.25, w: 14.2, d: 1.5 },
		{ id: 'jetty', kind: 'plank', x: -5, z: -5.25, w: 1.6, d: 1.5 },
		{ id: 'near-bank', kind: 'water', x: 0, z: -4, w: 20, d: 1 },
		// The gate itself, either side of the path from the seal.
		{ id: 'willow-gate-w', kind: 'tree', x: -2.3, z: 5.2, w: 1.4, d: 1.4 },
		{ id: 'willow-gate-e', kind: 'tree', x: 2.3, z: 5.2, w: 1.4, d: 1.4 },
		{ id: 'willow-nw', kind: 'tree', x: -8.3, z: -2.6, w: 1.6, d: 1.6 },
		{ id: 'willow-se', kind: 'tree', x: 7.5, z: 5.5, w: 1.6, d: 1.6 },
		{ id: 'bank-rocks', kind: 'rubble', x: 4.5, z: -2.8, w: 1, d: 0.7, h: 0.4 },
	],
	props: [
		{ id: 'willow-chest', kind: 'chest', x: -6.6, z: -3.6, loot: 12 },
		{ id: 'gate-pot-1', kind: 'pot', x: -4.5, z: 3.5, loot: 2 },
		{ id: 'gate-pot-2', kind: 'pot', x: -5.3, z: 4.4, loot: 2 },
		{ id: 'gate-pot-3', kind: 'pot', x: -4.2, z: 4.9, loot: 2 },
		{ id: 'bank-crate', kind: 'crate', x: 6, z: -3, loot: 3 },
	],
	spawns: [{ id: 'bank-rusher', kind: 'rusher', x: 2.5, z: -2.5 }],
	blockedDoors: ['ferry'],
};

/**
 * First sight of the river, through the door beside the forest seal. The south bank goes west, the islands east, and the ferry crosses north once it runs.
 */
export const willowGate: RoomDef = {
	id: 'willow-gate',
	name: 'room.willow-gate',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 1, y: -10 },
	spawn: { x: 0, z: 3.5 },
	// The river's first room points at whatever has changed beyond it, as stag-approach does in the forest.
	tellBoard: { x: 4, z: 3.6 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'seal-stone', toDoor: 'river', sealedBy: 'seal-stone' },
		{ id: 'west', side: 'west', offset: 0, to: 'reed-shallows', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'stepping-stones', toDoor: 'west' },
		{ id: 'ferry', side: 'north', offset: -5, to: 'ferry-landing', toDoor: 'ferry' },
	],
	states: {
		base,
	},
};

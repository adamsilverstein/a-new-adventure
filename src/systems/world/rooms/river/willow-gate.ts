import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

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
 * Left alone, the willows seed the lawn: three saplings in the open ground and reeds along the
 * near bank. The way through is the same, with trees to step round; the ferry stays barred.
 */
const overgrown = deriveState(base, {
	label: 'Willow saplings have grown up over the lawn',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	addBlocks: [
		{ id: 'willow-sapling-w', kind: 'tree', x: -5.5, z: 1.2, w: 1, d: 1 },
		{ id: 'willow-sapling-e', kind: 'tree', x: 5.8, z: 1.8, w: 1, d: 1 },
		{ id: 'willow-sapling-n', kind: 'tree', x: 0.5, z: -1.6, w: 1, d: 1 },
		// Low enough to see and shoot over, and clear of the walk to the jetty.
		{ id: 'reeds-w', kind: 'rubble', x: -1.5, z: -3, w: 2.6, d: 0.7, h: 0.5 },
		{ id: 'reeds-e', kind: 'rubble', x: 8.2, z: -3, w: 2.4, d: 0.7, h: 0.5 },
	],
});

/**
 * The river's turn: high water drowns the near bank to the rocks, and a backwater opens a deep
 * hole by the east door. The lawn and the jetty stay dry, so every door still walks. Built from
 * base on purpose: a flood after `overgrown` tears out the young willows and the reeds with them.
 */
const flooded = deriveState(base, {
	label: 'High water over the near bank, and a backwater by the east door',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	from: ['base', 'overgrown'],
	removeBlocks: ['near-bank', 'bank-rocks'],
	addBlocks: [
		{ id: 'high-water', kind: 'water', x: 0, z: -3.5, w: 20, d: 2 },
		{ id: 'backwater', kind: 'gap', x: 6.5, z: -1.75, w: 5, d: 1.5 },
	],
});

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
	gentle: true,
	// The river's first room points at whatever has changed beyond it, as stag-approach does in the forest.
	tellBoard: { x: 4, z: 3.6 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'seal-stone', toDoor: 'river', sealedBy: 'seal-stone' },
		{ id: 'west', side: 'west', offset: 0, to: 'reed-shallows', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'stepping-stones', toDoor: 'west' },
		{ id: 'ferry', side: 'north', offset: -5, to: 'ferry-landing', toDoor: 'ferry' },
	],
	states: { base, overgrown, flooded },
};

export const content: RiverRoomContent = {
	prizes: {
		// A basket a fisher hid in the new roots.
		overgrown: [prize('root-basket', -3.2, 2.2)],
		// Washed up on the lawn when the water rose.
		flooded: [prize('flood-wreck', 2, 0.8)],
	},
	notes: {
		'note.change.willow-gate.overgrown': 'Willow saplings have grown up over the lawn at the willow gate.',
		'note.change.willow-gate.flooded': 'The river rose at the willow gate. Mind the deep backwater by the east door.',
	},
	places: [
		{ state: 'overgrown', key: 'story.place.willow-gate.overgrown', text: 'Young willows crowd the lawn now. The river is harder to see.', changedNow: true },
		{ state: 'overgrown', key: 'story.place.willow-gate.overgrown-2', text: 'Young willows lean over the path. Step round them to reach the river.' },
		{ state: 'flooded', key: 'story.place.willow-gate.flooded', text: 'The river has come up over the near bank. The rocks are under water.', changedNow: true },
		{ state: 'flooded', key: 'story.place.willow-gate.flooded-2', text: 'High water still holds the near bank. Mind the backwater by the east door.' },
	],
};

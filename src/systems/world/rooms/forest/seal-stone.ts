import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Seal stone',
	blocks: [
		// The aisle.
		{ id: 'aisle-w1', kind: 'rubble', x: -2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-e1', kind: 'rubble', x: 2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-w2', kind: 'rubble', x: -2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-e2', kind: 'rubble', x: 2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
		// Framing behind the seal.
		{ id: 'stone-w', kind: 'pillar', x: -3.2, z: -3.4, w: 0.9, d: 0.9, h: 3 },
		{ id: 'stone-e', kind: 'pillar', x: 3.2, z: -3.4, w: 0.9, d: 0.9, h: 3 },
		{ id: 'pool', kind: 'water', x: 0, z: -5.6, w: 9, d: 2.4 },
		{ id: 'tree-nw', kind: 'tree', x: -6, z: -6, w: 1.4, d: 1.4 },
		{ id: 'tree-ne', kind: 'tree', x: 6, z: -6, w: 1.4, d: 1.4 },
		{ id: 'tree-w', kind: 'tree', x: -6.2, z: 2.4, w: 1.2, d: 1.2 },
		{ id: 'tree-e', kind: 'tree', x: 6.2, z: 2.5, w: 1.2, d: 1.2 },
	],
	props: [{ id: 'seal-stone', kind: 'seal-stone', x: 0, z: -2 }],
	spawns: [],
};


/** Brambles along the walls and the pool spreading round the stones: the seal looks forgotten. */
const overgrown = deriveState(base, {
	label: 'The seal is grown over',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	removeBlocks: ['pool'],
	addBlocks: [{ id: 'pool-wide', kind: 'water', x: 0, z: -5.6, w: 12, d: 3 }],
	addProps: [
		{ id: 'bramble-sw', kind: 'bramble', x: -4.6, z: 5.6 },
		{ id: 'bramble-se', kind: 'bramble', x: 4.6, z: 5.8 },
		{ id: 'bramble-w', kind: 'bramble', x: -6.4, z: -4.6 },
		{ id: 'bramble-e', kind: 'bramble', x: 6.5, z: -1 },
	],
});

/** The family cut the brambles back and set more stones along the aisle. */
const cleared = deriveState(overgrown, {
	label: 'The family cleared the way to the seal',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	from: ['overgrown'],
	minGeneration: 3,
	deeds: ['smashed', 'fought', 'died'],
	removeProps: ['bramble-sw', 'bramble-se', 'bramble-w', 'bramble-e'],
	addBlocks: [
		// Between the others, not further on: the way from the seal to the river's door stays open.
		{ id: 'aisle-w3', kind: 'rubble', x: -2, z: 2.6, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-e3', kind: 'rubble', x: 2, z: 2.6, w: 0.6, d: 0.6, h: 0.3 },
	],
});

/**
 * The forest seal, the end of the slice (guardian/, #65 and #71): one aisle of
 * low stones from the south door straight to the seal, two tall stones and a
 * still pool behind it to frame the seal-break cinematic. Nothing to fight or
 * smash on the way, so the only thing to do here is the seal. The door on to
 * the river (M3a) stays sealed until the seal is broken.
 */
export const sealStone: RoomDef = {
	id: 'seal-stone',
	name: 'room.seal-stone',
	area: 'forest',
	size: { width: 16, depth: 16 },
	map: { x: 1, y: -9 },
	spawn: { x: 0, z: 6.5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'guardian-glade', toDoor: 'north' },
		// The way on to the river (M3a), sealed until the forest seal breaks. In the west
		// wall rather than the north wall, which the seal-break shot looks straight at, and level with the seal:
		// further north a phone's hearts and coins cover it, as the picture stops at the walls (#704).
		{ id: 'river', side: 'west', offset: -0.5, to: 'willow-gate', toDoor: 'south', sealedBy: 'seal-stone' },
	],
	states: {
		base,
		overgrown,
		cleared,
	},
};

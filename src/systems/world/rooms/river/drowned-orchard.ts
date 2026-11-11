import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The river came over the bank and stayed: the west and north of the orchard stand in shallows,
 * rows of apple trees in the water and a midge swarm among them. The way from the south door to
 * the east is dry ground past a sinkhole and a fallen trunk; the orchard's chest is in the flooded
 * south-west corner.
 */
const base: RoomStateDef = {
	label: 'Drowned orchard',
	blocks: [
		{ id: 'flood-w', kind: 'water', x: -4, z: -1, w: 12, d: 13.5 },
		{ id: 'flood-ne', kind: 'water', x: 6, z: -5, w: 8, d: 6 },
		{ id: 'sinkhole', kind: 'gap', x: 5, z: 3, w: 1.6, d: 1.6 },
		{ id: 'fallen-apple', kind: 'rubble', x: -1, z: 3.5, w: 2.4, d: 0.6, h: 0.5 },
		{ id: 'apple-1', kind: 'tree', x: -7.5, z: -5, w: 1.2, d: 1.2 },
		{ id: 'apple-2', kind: 'tree', x: -7.5, z: -1, w: 1.2, d: 1.2 },
		{ id: 'apple-3', kind: 'tree', x: -7.5, z: 3, w: 1.2, d: 1.2 },
		{ id: 'apple-4', kind: 'tree', x: -3.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-5', kind: 'tree', x: -4, z: 0.5, w: 1.2, d: 1.2 },
		{ id: 'apple-6', kind: 'tree', x: 0.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-7', kind: 'tree', x: 4.5, z: -5.5, w: 1.2, d: 1.2 },
		{ id: 'apple-8', kind: 'tree', x: 0.5, z: -1.5, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'orchard-chest', kind: 'chest', x: -8.6, z: 6.2, loot: 12 },
		{ id: 'apple-barrel-1', kind: 'barrel', x: 6.5, z: 5.5, loot: 4 },
		{ id: 'apple-barrel-2', kind: 'barrel', x: 7.4, z: 6.3, loot: 4 },
		{ id: 'orchard-pot', kind: 'pot', x: -5.5, z: -6.8, loot: 2 },
		{ id: 'orchard-crate', kind: 'crate', x: 3, z: -3, loot: 3 },
	],
	// No count: the river's tuning makes it seven (W1-07). About 9.5 m from both arrivals, so the idle cloud stays off the doors.
	spawns: [{ id: 'midges', kind: 'swarm', x: -3, z: -2.5 }],
};

/** Left alone, reeds grow up between the drowned rows and young apple trees take the dry ground. */
const overgrown = deriveState(base, {
	label: 'Reeds in the drowned rows, and young apple trees on the dry ground',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	addBlocks: [
		// Low enough to see and shoot over.
		{ id: 'reeds-w', kind: 'rubble', x: -6, z: -3.5, w: 2, d: 0.6, h: 0.5 },
		{ id: 'reeds-mid', kind: 'rubble', x: -1.5, z: -3.2, w: 1.8, d: 0.6, h: 0.5 },
		{ id: 'reeds-ne', kind: 'rubble', x: 6.5, z: -4.5, w: 2, d: 0.6, h: 0.5 },
		{ id: 'sapling-1', kind: 'tree', x: 2.8, z: -1.2, w: 1, d: 1 },
		{ id: 'sapling-2', kind: 'tree', x: 7.5, z: 2, w: 1, d: 1 },
	],
});

/**
 * The river's turn: the water the orchard has stood in since before the family came falls back
 * and leaves silt. One pool is left among the west rows; the sinkhole has filled in. Built from
 * base on purpose: after `overgrown`, the reeds go with the water.
 */
const silted = deriveState(base, {
	label: 'The flood has drained to one pool, and silt filled the sinkhole',
	tell: { kind: 'silted', label: 'tell.silted' },
	deeds: ['flood'],
	from: ['base', 'overgrown'],
	removeBlocks: ['flood-w', 'flood-ne', 'sinkhole'],
	addBlocks: [
		{ id: 'pool-w', kind: 'water', x: -6.5, z: -2, w: 6, d: 7 },
		{ id: 'driftwood', kind: 'rubble', x: 4, z: -1, w: 1.6, d: 0.5, h: 0.4 },
	],
});

/**
 * An orchard standing in the water, and a midge swarm.
 */
export const drownedOrchard: RoomDef = {
	id: 'drowned-orchard',
	name: 'room.drowned-orchard',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: -1, y: -12 },
	spawn: { x: 1.5, z: 5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ferry-landing', toDoor: 'north' },
		{ id: 'east', side: 'east', offset: 0, to: 'toll-house', toDoor: 'west' },
	],
	states: { base, overgrown, silted },
};

export const content: RiverRoomContent = {
	prizes: {
		// A picker's basket left by the new trees.
		overgrown: [prize('pickers-basket', 4, 0.8)],
		// Turned up in the silt by the fallen apple tree.
		silted: [prize('silt-hoard', -2, 5)],
	},
	notes: {
		'note.change.drowned-orchard.overgrown': 'Reeds and young apple trees have filled the drowned orchard.',
		'note.change.drowned-orchard.silted': 'The water drained out of the drowned orchard. Only one pool is left.',
	},
	places: [
		{ state: 'overgrown', key: 'story.place.drowned-orchard.overgrown', text: 'Reeds have grown up between the drowned rows.', changedNow: true },
		{ state: 'overgrown', key: 'story.place.drowned-orchard.overgrown-2', text: 'Young apple trees stand on the dry ground by the barrels.' },
		{ state: 'silted', key: 'story.place.drowned-orchard.silted', text: 'The orchard stands on dry silt now. One pool is left under the trees.', changedNow: true },
		{ state: 'silted', key: 'story.place.drowned-orchard.silted-2', text: 'Mud dries between the apple rows. The sinkhole has filled in.' },
	],
};

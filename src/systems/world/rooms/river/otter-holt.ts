import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * Hidden chests in the banks.
 *
 * A high bank runs along the north wall with two holts dug into it, each walled off with a
 * cracked wall: break in for a hidden chest. The east holt is on the near side; the west one,
 * with the lantern moth's chest, is past a dash over the stream. A keelback sleeps on that side
 * (#570): the heir sees it across water it can't cross, and picks where to land.
 * The east holt's `otter-chest` holds coins only, no item.
 */
const base: RoomStateDef = {
	label: 'Otter holt',
	blocks: [
		{ id: 'bank-w', kind: 'rubble', x: -8.5, z: -6.5, w: 3, d: 3, h: 1.4 },
		{ id: 'bank-mid', kind: 'rubble', x: 0.5, z: -6.5, w: 11, d: 3, h: 1.4 },
		{ id: 'bank-e', kind: 'rubble', x: 9, z: -6.5, w: 2, d: 3, h: 1.4 },
		{ id: 'stream', kind: 'gap', x: 1, z: 1.5, w: 1.5, d: 13 },
		{ id: 'shallows-w', kind: 'water', x: -0.1, z: 1.5, w: 0.7, d: 13 },
		{ id: 'shallows-e', kind: 'water', x: 2.1, z: 1.5, w: 0.7, d: 13 },
	],
	props: [
		{ id: 'holt-wall-w', kind: 'cracked-wall', x: -6, z: -5.2 },
		{ id: 'moth-chest', kind: 'hidden-chest', x: -6, z: -6.9, loot: 15 },
		{ id: 'holt-wall-e', kind: 'cracked-wall', x: 7, z: -5.2 },
		{ id: 'otter-chest', kind: 'hidden-chest', x: 7, z: -6.9, loot: 15 },
		{ id: 'bank-pot-1', kind: 'pot', x: 8.6, z: 5.8, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: -8.4, z: 6.2, loot: 2 },
	],
	spawns: [
		{ id: 'west-keelback', kind: 'tank', x: -2.2, z: 4.5 },
		{ id: 'west-weak', kind: 'weak-rusher', x: -3, z: -3 },
	],
};

/**
 * High water (the river's turn): the stream splits round a new islet, so the far side is two
 * dashes away. A rusher is penned on the islet between them, and the keelback has moved up the
 * bank. The flood washed a chest up on the near bank.
 */
const flooded = deriveState(base, {
	label: 'The stream split round a new islet',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	addBlocks: [
		{ id: 'flood-stream', kind: 'gap', x: -3, z: 1.5, w: 1.5, d: 13 },
		{ id: 'flood-shallows', kind: 'water', x: -4.1, z: 1.5, w: 0.7, d: 13 },
	],
	// The weak rusher is on the islet: it can't cross the water either side.
	spawns: [
		{ id: 'west-keelback', kind: 'tank', x: -4.9, z: 6.3 },
		{ id: 'west-weak', kind: 'weak-rusher', x: -1, z: -2.5 },
	],
});

/**
 * Cleared (smashed): the bank between the holts was dug away, so once both cracked walls are
 * down, a passage runs from one holt to the other round the head of the stream: the far side
 * without a dash. Only a low lip of the bank is left in front of it.
 */
const cleared = deriveState(base, {
	label: 'The bank between the holts was dug away',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['smashed'],
	from: ['base', 'flooded'],
	removeBlocks: ['bank-mid'],
	addBlocks: [{ id: 'bank-lip', kind: 'rubble', x: 0.5, z: -5.25, w: 11, d: 0.5, h: 0.6 }],
});

export const otterHolt: RoomDef = {
	id: 'otter-holt',
	name: 'room.otter-holt',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -12 },
	spawn: { x: 6, z: 3 },
	dangerDelay: 2,
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'weir', toDoor: 'west' },
		{ id: 'west', side: 'west', offset: 0, to: 'bridge-foot', toDoor: 'east' },
	],
	states: { base, flooded, cleared },
};

export const content: RiverRoomContent = {
	prizes: {
		// Washed up on the near bank.
		flooded: [prize('stream-wreck', 3.6, -2.5)],
		// Left by the diggers at the foot of the bank, clear of the passage so it never blocks it.
		cleared: [prize('diggers-cache', 3.8, -3.9)],
	},
	notes: {
		'note.change.otter-holt.flooded': 'High water split the stream at the otter holt. Two dashes to the far side now.',
		'note.change.otter-holt.cleared': 'The bank between the otter holts has been dug away. Break both walls and walk round the stream.',
	},
	places: [
		{ state: 'flooded', key: 'story.place.otter-holt.flooded', text: 'High water has split the stream in two. An islet stands between.', changedNow: true },
		{ state: 'flooded', key: 'story.place.otter-holt.flooded-2', text: 'The stream still runs in two channels round the islet.' },
		{ state: 'cleared', key: 'story.place.otter-holt.cleared', text: 'The bank between the holts has been dug away.', changedNow: true },
		{ state: 'cleared', key: 'story.place.otter-holt.cleared-2', text: 'Only a low lip of earth is left where the high bank stood.' },
	],
};

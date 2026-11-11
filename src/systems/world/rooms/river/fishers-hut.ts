import { deriveState } from '../derive';
import type { NpcDef, RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/** The fisher child, east of the hut, facing the south door. States made with `deriveState` carry her over; a hand-written state lists her again. */
export const FISHERS_HUT_WITNESSES: NpcDef[] = [{ id: 'fisher-child', role: 'fisher-child', x: -2.5, z: 4.2, facing: 0 }];

/**
 * The fisher child, and the kingfisher feather.
 *
 * A quiet room after the island. A footbridge crosses the south channel to a sandbar, where the
 * kingfisher chest sits at the east end; the north channel has no bridge, so the way on is a
 * dash. The hut stands on the south bank.
 *
 * The fisher child (W2-07) stands at (-2.5, 4.2), east of the hut: keep that spot clear.
 */
const base: RoomStateDef = {
	label: "Fisher's hut",
	blocks: [
		{ id: 'channel-n', kind: 'gap', x: 0, z: -3.5, w: 20, d: 1.5 },
		// The south channel stops either side of the footbridge: a plank is floor in its own rectangle.
		{ id: 'channel-s-w', kind: 'gap', x: -6.375, z: 1, w: 7.25, d: 1.5 },
		{ id: 'channel-s-e', kind: 'gap', x: 4.375, z: 1, w: 11.25, d: 1.5 },
		{ id: 'footbridge', kind: 'plank', x: -2, z: 1, w: 1.5, d: 1.5 },
		{ id: 'shallows-s', kind: 'water', x: 0, z: 2.1, w: 20, d: 0.7 },
		{ id: 'shallows-n', kind: 'water', x: 0, z: -4.6, w: 20, d: 0.7 },
		{ id: 'fishers-hut', kind: 'wall', x: -6, z: 4.5, w: 4, d: 3 },
		{ id: 'drying-fence', kind: 'wall', x: 6, z: -6.4, w: 3, d: 0.3, h: 1.2 },
	],
	props: [
		{ id: 'kingfisher-chest', kind: 'chest', x: 6.5, z: -1.25, loot: 12 },
		{ id: 'net-barrel', kind: 'barrel', x: -3.2, z: 6.8, loot: 4 },
		{ id: 'bank-pot-1', kind: 'pot', x: 8, z: 4.2, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 8.8, z: 5.1, loot: 2 },
		{ id: 'sandbar-pot', kind: 'pot', x: 2.5, z: -1.6, loot: 2 },
	],
	spawns: [],
	npcs: FISHERS_HUT_WITNESSES,
};

/**
 * High water (the river's turn): the river rose over the footbridge and up the south bank, so the
 * sandbar and the kingfisher chest take a dash from the hut, and the way on is two dashes.
 */
const flooded = deriveState(base, {
	label: 'The river rose over the footbridge',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	removeBlocks: ['channel-s-w', 'channel-s-e', 'footbridge', 'shallows-s'],
	addBlocks: [
		{ id: 'high-channel-s', kind: 'gap', x: 0, z: 1.6, w: 20, d: 1.5 },
		{ id: 'high-shallows-s', kind: 'water', x: 0, z: 2.65, w: 20, d: 0.7 },
	],
});

/**
 * Silt, after the flood: the water fell back, but the footbridge went with it. Silt narrowed the
 * south channel and closed the north one's east end, so the way on is one dash and a walk round
 * by the drying fence.
 */
const silted = deriveState(flooded, {
	label: 'Silt closed the north channel at its east end',
	tell: { kind: 'silted', label: 'tell.silted' },
	deeds: ['flood'],
	from: ['flooded'],
	removeBlocks: ['high-channel-s', 'high-shallows-s', 'channel-n', 'shallows-n'],
	addBlocks: [
		{ id: 'silt-channel-s', kind: 'gap', x: 0, z: 1.25, w: 20, d: 1 },
		{ id: 'silt-shallows-s', kind: 'water', x: 0, z: 2.1, w: 20, d: 0.7 },
		{ id: 'channel-n-w', kind: 'gap', x: -2.5, z: -3.5, w: 15, d: 1.5 },
		{ id: 'shallows-n-w', kind: 'water', x: -2.5, z: -4.6, w: 15, d: 0.7 },
		{ id: 'silt-ford', kind: 'water', x: 7.5, z: -3.5, w: 5, d: 1.5 },
	],
});

export const fishersHut: RoomDef = {
	id: 'fishers-hut',
	name: 'room.fishers-hut',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -11 },
	spawn: { x: 1.5, z: 5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'heron-island', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'weir', toDoor: 'south' },
	],
	states: { base, flooded, silted },
};

export const content: RiverRoomContent = {
	prizes: {
		// Washed onto the sandbar where the footbridge came down.
		flooded: [prize('footbridge-wreck', -2, -0.3)],
		// Left on the sandbar as the water fell.
		silted: [prize('silt-cache', -5, -0.4)],
	},
	notes: {
		'note.change.fishers-hut.flooded': "The river rose over the footbridge at the fisher's hut. You will have to dash.",
		'note.change.fishers-hut.silted': "The flood took the fisher's footbridge, but silt has closed the far channel at its east end.",
	},
	places: [
		{ state: 'flooded', key: 'story.place.fishers-hut.flooded', text: "The river has risen over the fisher's footbridge.", changedNow: true },
		{ state: 'flooded', key: 'story.place.fishers-hut.flooded-2', text: 'Water still runs where the footbridge stood.' },
		{ state: 'silted', key: 'story.place.fishers-hut.silted', text: 'The water is down, but the footbridge is gone. Silt fills the far channel by the fence.', changedNow: true },
		{ state: 'silted', key: 'story.place.fishers-hut.silted-2', text: 'Silt has closed the far channel by the drying fence.' },
	],
};

import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * Dash gaps over the water, stone to stone.
 *
 * Three channels run bank to bank, so the way east is three dashes over 3 m stones with room
 * to run up. A perched caster on the north islet shoots down the stones; a cross channel keeps
 * it there, and a second one cuts off the chest islet to the south, a fourth dash for the prize.
 */
const base: RoomStateDef = {
	label: 'Stepping stones',
	blocks: [
		{ id: 'channel-w', kind: 'gap', x: -4.5, z: 0, w: 1.5, d: 16 },
		{ id: 'channel-mid', kind: 'gap', x: 0, z: 0, w: 1.5, d: 16 },
		{ id: 'channel-e', kind: 'gap', x: 4.5, z: 0, w: 1.5, d: 16 },
		// Cross channels run into the main ones either side, so no seam is left where they meet.
		{ id: 'cross-n', kind: 'gap', x: -2.25, z: -4.5, w: 6, d: 1.5 },
		{ id: 'cross-s', kind: 'gap', x: 2.25, z: 4.5, w: 6, d: 1.5 },
		// Shallows on both banks, so the river reads as water to dash, not a drop.
		{ id: 'shallows-w', kind: 'water', x: -5.6, z: 0, w: 0.7, d: 16 },
		{ id: 'shallows-e', kind: 'water', x: 5.6, z: 0, w: 0.7, d: 16 },
		{ id: 'bank-rocks-w', kind: 'rubble', x: -8.6, z: -6.6, w: 1.6, d: 1.2, h: 0.5 },
		{ id: 'bank-rocks-e', kind: 'rubble', x: 8.4, z: 6.4, w: 1.4, d: 1.2, h: 0.5 },
	],
	props: [
		{ id: 'bank-pot-1', kind: 'pot', x: -8.2, z: 4.5, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: -7.4, z: 5.4, loot: 2 },
		{ id: 'stone-pot', kind: 'pot', x: -2.25, z: 5.5, loot: 2 },
		{ id: 'stone-chest', kind: 'chest', x: 2.25, z: 6.6, loot: 12 },
		{ id: 'far-bank-crate', kind: 'crate', x: 8.2, z: -5.8, loot: 3 },
	],
	spawns: [{ id: 'islet-caster', kind: 'caster', x: -2.25, z: -6.8, perch: true }],
};

/**
 * High water (the river's turn): the river runs over the middle of both stones, so the straight
 * way across is gone. The heir crosses by the stones' north or south ends, four islands where there were two.
 */
const flooded = deriveState(base, {
	label: 'High water runs over the middle of the stones',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	// Bank to bank across both stones, running into all three channels.
	addBlocks: [{ id: 'high-water', kind: 'gap', x: 0, z: 0, w: 10.5, d: 1.5 }],
});

/**
 * Silt, after the flood: the water fell back and left a sandbar between the stones' south ends.
 * The middle channel stops short of it, so the two stones and the chest islet are one walk, and
 * the way east is two dashes instead of three.
 */
const silted = deriveState(flooded, {
	label: 'A sandbar joins the stones where the water fell back',
	tell: { kind: 'silted', label: 'tell.silted' },
	deeds: ['flood'],
	from: ['flooded'],
	removeBlocks: ['high-water', 'channel-mid'],
	addBlocks: [
		{ id: 'channel-mid-n', kind: 'gap', x: 0, z: -3.5, w: 1.5, d: 9 },
		{ id: 'sandbar-pool', kind: 'water', x: 0, z: 2.2, w: 1.5, d: 1.2 },
	],
});

export const steppingStones: RoomDef = {
	id: 'stepping-stones',
	name: 'room.stepping-stones',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -10 },
	spawn: { x: -7.5, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'willow-gate', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'heron-island', toDoor: 'west' },
	],
	states: { base, flooded, silted },
};

export const content: RiverRoomContent = {
	prizes: {
		// Washed up on the west stone's south end, a dash from the bank.
		flooded: [prize('stone-wreck', -2.25, 2.5)],
		// Left on the new sandbar.
		silted: [prize('sandbar-cache', 0, 6.6)],
	},
	notes: {
		'note.change.stepping-stones.flooded': 'High water runs over the middle of the stepping stones. Cross at their ends.',
		'note.change.stepping-stones.silted': 'The river fell back and left a sandbar between the stepping stones. Two dashes now, not three.',
	},
	places: [
		{ state: 'flooded', key: 'story.place.stepping-stones.flooded', text: 'The river runs high over the stepping stones. Their middles are under water.', changedNow: true },
		{ state: 'flooded', key: 'story.place.stepping-stones.flooded-2', text: 'High water still runs over the middle of the stones.' },
		{ state: 'silted', key: 'story.place.stepping-stones.silted', text: 'The water has fallen back. A sandbar joins the stepping stones.', changedNow: true },
		{ state: 'silted', key: 'story.place.stepping-stones.silted-2', text: 'Sand lies between the stones where the river ran.' },
	],
};

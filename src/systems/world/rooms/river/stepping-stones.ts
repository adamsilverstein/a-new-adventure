import type { RoomDef, RoomStateDef } from '../types';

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
	states: { base },
};

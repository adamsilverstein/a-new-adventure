import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Old ford',
	blocks: [
		// Two deep channels across the room with a sandbar between: the ford is two dashes.
		{ id: 'channel-s', kind: 'gap', x: 0, z: 2.5, w: 26, d: 1.5 },
		{ id: 'channel-n', kind: 'gap', x: 0, z: -1.5, w: 26, d: 1.5 },
		// Shallows along both banks, so the channels read as river, not a cliff.
		{ id: 'shallows-s', kind: 'water', x: 0, z: 3.65, w: 26, d: 0.8 },
		{ id: 'shallows-n', kind: 'water', x: 0, z: -2.65, w: 26, d: 0.8 },
		// The ford's old stones mark the crossing lane, x -6.6 to -3.4.
		{ id: 'ford-s-w', kind: 'rubble', x: -6.6, z: 4.4, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'ford-s-e', kind: 'rubble', x: -3.4, z: 4.4, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'ford-bar-w', kind: 'rubble', x: -6.6, z: 0.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'ford-bar-e', kind: 'rubble', x: -3.4, z: 0.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'ford-n-w', kind: 'rubble', x: -6.6, z: -3.4, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'ford-n-e', kind: 'rubble', x: -3.4, z: -3.4, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'willow-nw', kind: 'tree', x: -11.4, z: -6.6, w: 1.6, d: 1.6 },
		{ id: 'willow-sw', kind: 'tree', x: -11.8, z: 6.8, w: 1.4, d: 1.4 },
		{ id: 'willow-se', kind: 'tree', x: 11.4, z: 6.6, w: 1.6, d: 1.6 },
		{ id: 'alder-n', kind: 'tree', x: 1.5, z: -6.8, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'bar-chest', kind: 'chest', x: -11, z: 0.5, loot: 15 },
		{ id: 'bank-pot-s', kind: 'pot', x: -1, z: 6, loot: 2 },
		{ id: 'bank-pot-n', kind: 'pot', x: 3.4, z: -5.4, loot: 2 },
		{ id: 'bank-barrel', kind: 'barrel', x: 8.4, z: 6.4, loot: 4 },
		{ id: 'bank-crate', kind: 'crate', x: -8.6, z: -6.8, loot: 3 },
	],
	// A crossfire pair at right angles over the crossing lane: one on the far bank fires south
	// down the lane, one at the sandbar's east tip fires west along it. Fire order is spawn order.
	spawns: [
		{ id: 'caster-bank', kind: 'caster', x: -5, z: -6.5, perch: true },
		{ id: 'caster-bar', kind: 'caster', x: 11, z: 0.5, perch: true },
	],
	blockedDoors: ['south'],
};

/**
 * High water, on the river's turn (#277): both channels run wider, still a dash each, and the
 * sandbar between them shrinks under the shallows. The south door stays shut unless the bridge
 * has fallen. Something the flood carried down lies on the north bank.
 */
const flooded = deriveState(base, {
	label: 'High water over the ford',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	removeBlocks: ['channel-s', 'channel-n', 'shallows-s', 'shallows-n'],
	addBlocks: [
		{ id: 'channel-s', kind: 'gap', x: 0, z: 2.6, w: 26, d: 1.8 },
		{ id: 'channel-n', kind: 'gap', x: 0, z: -1.6, w: 26, d: 1.8 },
		{ id: 'flood-s', kind: 'water', x: 0, z: 4.2, w: 26, d: 1.4 },
		{ id: 'flood-n', kind: 'water', x: 0, z: -3.2, w: 26, d: 1.4 },
		{ id: 'flood-bar', kind: 'water', x: 2, z: 0.5, w: 22, d: 2.2 },
		{ id: 'fallen-log-drift', kind: 'rubble', x: 5, z: 5.7, w: 2, d: 0.45, h: 0.35 },
	],
	addProps: [{ id: 'prize-flood-wreck', kind: 'chest', x: -0.5, z: -4.8, loot: 15, prize: true }],
});

/**
 * Low water, the turn after the flood (#277): silt fills the north channel and joins the sandbar
 * to the far bank, so the ford is one dash, and the south door opens from the toll house
 * whatever the bridge's state. The falling water left something on the new ground.
 */
const silted = deriveState(base, {
	label: 'Low water, the north channel silted up',
	tell: { kind: 'silted', label: 'tell.silted' },
	deeds: ['flood'],
	from: ['flooded'],
	removeBlocks: ['channel-n', 'shallows-n'],
	addBlocks: [
		{ id: 'silt-reeds-1', kind: 'tree', x: 8, z: -1.6, w: 1.6, d: 0.8, h: 0.9 },
		{ id: 'silt-reeds-2', kind: 'tree', x: -10, z: -1.4, w: 1.4, d: 0.8, h: 0.9 },
	],
	addProps: [{ id: 'prize-silt-find', kind: 'chest', x: 2, z: -1.5, loot: 15, prize: true }],
	blockedDoors: [],
});

/**
 * The long way round to the seal, the price of slaying the troll: two deep channels
 * to dash across under a crossfire of perched casters, then the far bank east to
 * river-seal. The south door is shut by high water in base; the fallen bridge
 * opens it (toll-house's `openedBy`). The chest sits on the sandbar, a dash from
 * either bank. On the river's turns it floods, then silts to low water, which opens
 * the south door too.
 */
export const oldFord: RoomDef = {
	id: 'old-ford',
	name: 'room.old-ford',
	area: 'river',
	size: { width: 26, depth: 18 },
	map: { x: 0, y: -13 },
	spawn: { x: -8, z: 7 },
	doors: [
		{ id: 'south', side: 'south', offset: -8, to: 'toll-house', toDoor: 'ford' },
		{ id: 'north', side: 'north', offset: 6, to: 'river-seal', toDoor: 'west' },
	],
	states: { base, flooded, silted },
};

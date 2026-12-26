import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

/**
 * A broken bridge over a stream, crossed in dashes.
 *
 * Tests dashing under fire: the stream's 1.5 m channel cuts the heir off from the west door,
 * with clear run-up on both banks and the broken bridge's stones marking the crossing. A side
 * channel rings an island where a caster shoots across the water and guards a chest; dash
 * over to silence it, or take the hits and cross.
 */
const base: RoomStateDef = {
	label: 'Mossy bridge',
	blocks: [
		// The stream: a deep channel with walkable shallows either side.
		{ id: 'channel', kind: 'gap', x: -5, z: 0, w: 1.5, d: 14 },
		{ id: 'shallows-w', kind: 'water', x: -6.3, z: 0, w: 1.1, d: 14 },
		// The east shallows stop either side of the side channel, so no water covers its hole.
		{ id: 'shallows-e-s', kind: 'water', x: -3.7, z: 2.625, w: 1.1, d: 8.75 },
		{ id: 'shallows-e-n', kind: 'water', x: -3.7, z: -5.125, w: 1.1, d: 3.75 },
		// The side channel that makes the island. It runs into the main channel, so no seam is left where they meet.
		{ id: 'side-channel', kind: 'gap', x: 3.5, z: -2.5, w: 17, d: 1.5 },
		// Shallows along both banks of the side channel, so from the camera it reads as a stream to dash, not a cliff up to a ledge (#215).
		// The south strip starts clear of the flooded state's ford-wreck prize.
		{ id: 'side-shallows-s', kind: 'water', x: 5.4, z: -1.3, w: 12.7, d: 0.9 },
		{ id: 'side-shallows-n', kind: 'water', x: 4.3, z: -3.65, w: 14.9, d: 0.8 },
		// What's left of the bridge: its stones on either bank.
		{ id: 'bridge-w-1', kind: 'rubble', x: -6.4, z: -1.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'bridge-w-2', kind: 'rubble', x: -6.4, z: 1.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'bridge-e-1', kind: 'rubble', x: -3.6, z: -1.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'bridge-e-2', kind: 'rubble', x: -3.6, z: 1.5, w: 0.7, d: 0.6, h: 0.4 },
		{ id: 'oak-se', kind: 'tree', x: 8, z: 4, w: 1.6, d: 1.6 },
		{ id: 'willow-n', kind: 'tree', x: -9, z: -4.5, w: 2, d: 2 },
		{ id: 'willow-s', kind: 'tree', x: -9.5, z: 4.5, w: 1.6, d: 2 },
	],
	props: [
		{ id: 'bank-pot-1', kind: 'pot', x: -1.5, z: 3, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 1, z: 1.2, loot: 2 },
		{ id: 'bank-crate', kind: 'crate', x: 10.5, z: 5.5, loot: 3 },
		{ id: 'island-chest', kind: 'chest', x: 10, z: -5.4, loot: 15 },
		{ id: 'island-pot-1', kind: 'pot', x: 1, z: -5.5, loot: 2 },
		{ id: 'island-pot-2', kind: 'pot', x: -2.5, z: -4.5, loot: 2 },
		{ id: 'west-barrel', kind: 'barrel', x: -11, z: -6.2, loot: 4 },
	],
	spawns: [{ id: 'island-caster', kind: 'caster', x: 7, z: -5.2 }],
};

/** The stream rose: the bridge stones are under water, and silt has filled the side channel's east end into a ford. */
const flooded = deriveState(base, {
	label: 'The stream rose and silted a ford to the island',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['visited', 'time'],
	removeBlocks: ['side-channel', 'bridge-w-1', 'bridge-w-2', 'bridge-e-1', 'bridge-e-2'],
	addBlocks: [
		{ id: 'side-channel-w', kind: 'gap', x: 1, z: -2.5, w: 12, d: 1.5 },
		{ id: 'ford', kind: 'water', x: 9.5, z: -2.5, w: 5, d: 1.5 },
		{ id: 'flood-se', kind: 'water', x: 4, z: 3, w: 8, d: 4 },
	],
	// The ford lets a rusher off the island too.
	spawns: [...base.spawns, { id: 'ford-rusher', kind: 'rusher', x: 3, z: -5.2 }],
});

/** The flood undercut the west bank: a second channel, so the quick way to the west door is two dashes in a row, or wade the ford by the south wall. */
const collapsed = deriveState(flooded, {
	label: 'The west bank fell in, cutting a second channel',
	tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
	from: ['flooded'],
	deeds: ['died', 'fought'],
	removeBlocks: ['willow-n', 'willow-s'],
	addBlocks: [
		// Stops short of the south wall: a narrow ford there lets a struggling heir walk round instead of dashing twice.
		{ id: 'west-channel', kind: 'gap', x: -8.5, z: -0.9, w: 1.5, d: 12.2 },
		{ id: 'west-ford', kind: 'water', x: -8.5, z: 6.1, w: 1.5, d: 1.8 },
		{ id: 'bank-rubble', kind: 'rubble', x: -10.6, z: 4.5, w: 1, d: 0.8, h: 0.4 },
	],
});

export const mossyBridge: RoomDef = {
	id: 'mossy-bridge',
	name: 'room.mossy-bridge',
	area: 'forest',
	size: { width: 24, depth: 14 },
	map: { x: 2, y: -2 },
	spawn: { x: 0, z: 4 },
	dangerDelay: 1,
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ember-hollow', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'woodcutter-camp', toDoor: 'east' },
	],
	states: { base, flooded, collapsed },
};

import type { RoomDef, RoomStateDef } from '../types';

/**
 * The toll-keeper's house in the north-west corner, a road east to the bridge with the troll's
 * toll post by the east door, and the old ford's shallows under the north door. Two rushers on
 * the road. The ford door is barred from old-ford's side until the water falls or the bridge does.
 */
const base: RoomStateDef = {
	label: 'Toll house',
	blocks: [
		{ id: 'toll-house', kind: 'wall', x: -6.75, z: -5.25, w: 6.5, d: 5.5, h: 3 },
		{ id: 'ford-shallows', kind: 'water', x: 1.5, z: -6.6, w: 6, d: 2.3 },
		// A low fence along the road, open at both ends (#139).
		{ id: 'fence-s', kind: 'rubble', x: 0, z: 5.5, w: 7, d: 0.35, h: 0.7 },
		{ id: 'willow-se', kind: 'tree', x: 8, z: 6, w: 1.4, d: 1.4 },
		{ id: 'willow-sw', kind: 'tree', x: -8.3, z: 6.2, w: 1.4, d: 1.4 },
	],
	props: [
		// Pay here (W2-04): reached from the east door before the road goes on to the bridge.
		{ id: 'toll-post', kind: 'toll-post', x: 6, z: -2.2 },
		{ id: 'toll-chest', kind: 'chest', x: -2.6, z: -4, loot: 12 },
		{ id: 'toll-barrel', kind: 'barrel', x: -4.5, z: -1.8, loot: 4 },
		{ id: 'road-crate', kind: 'crate', x: -6.5, z: 4, loot: 3 },
		{ id: 'toll-pot-1', kind: 'pot', x: 2.5, z: 6.5, loot: 2 },
		{ id: 'toll-pot-2', kind: 'pot', x: 3.4, z: 7, loot: 2 },
	],
	spawns: [
		{ id: 'toll-rusher-1', kind: 'rusher', x: -2.5, z: 4 },
		{ id: 'toll-rusher-2', kind: 'rusher', x: 3.5, z: 3.5 },
	],
};

/**
 * The troll's toll post, before the bridge. The old ford is north, shut until the water falls or the bridge does.
 */
export const tollHouse: RoomDef = {
	id: 'toll-house',
	name: 'room.toll-house',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 0, y: -12 },
	spawn: { x: 0, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'drowned-orchard', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'bridge-foot', toDoor: 'west' },
		{ id: 'ford', side: 'north', offset: 0, to: 'old-ford', toDoor: 'south', openedBy: { roomId: 'ruined-bridge', states: ['fallen'] } },
	],
	states: {
		base,
	},
};

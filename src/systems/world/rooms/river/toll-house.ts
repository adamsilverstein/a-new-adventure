import type { RoomDef } from '../types';

/**
 * The troll's toll post, before the bridge. The old ford is north, shut until the water falls or the bridge does.
 *
 * A stub from the M3a contracts (#264): set A's room work (#267) lays out its base.
 */
export const tollHouse: RoomDef = {
	id: 'toll-house',
	name: 'room.toll-house',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 0, y: -12 },
	spawn: { x: 0, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'drowned-orchard', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'bridge-foot', toDoor: 'west' },
		{ id: 'ford', side: 'north', offset: 0, to: 'old-ford', toDoor: 'south', openedBy: { roomId: 'ruined-bridge', states: ['fallen'] } },
	],
	states: {
		base: {
			label: 'Toll house',
			blocks: [],
			props: [],
			spawns: [],
		},
	},
};

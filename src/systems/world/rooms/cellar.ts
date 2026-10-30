import type { RoomDef } from './types';

/** Dead-end storeroom under the well yard: crates, a caster and a chest. */
export const cellar: RoomDef = {
	id: 'cellar',
	name: 'room.cellar',
	area: 'village',
	size: { width: 12, depth: 12 },
	map: { x: -1, y: 3 },
	spawn: { x: 0, z: -4 },
	doors: [{ id: 'north', side: 'north', offset: 0, to: 'well-yard', toDoor: 'south' }],
	states: {
		base: {
			label: 'Cellar',
			blocks: [{ id: 'shelf', kind: 'wall', x: -4, z: 1, w: 0.6, d: 5, h: 2 }],
			props: [
				{ id: 'chest', kind: 'chest', x: 3.5, z: 4, loot: 12 },
				{ id: 'crate-1', kind: 'crate', x: -2.5, z: 4, loot: 4 },
				{ id: 'crate-2', kind: 'crate', x: -1.5, z: 4.5, loot: 4 },
				{ id: 'crate-3', kind: 'crate', x: -2.1, z: 3, loot: 4 },
				{ id: 'barrel-1', kind: 'barrel', x: 4.5, z: -4.5, loot: 3 },
				{ id: 'barrel-2', kind: 'barrel', x: 4.5, z: -3.3, loot: 3 },
			],
			spawns: [{ id: 'caster-1', kind: 'caster', x: 0, z: 4.5 }],
		},
	},
};

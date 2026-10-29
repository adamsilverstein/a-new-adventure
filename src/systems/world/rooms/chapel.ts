import type { RoomDef } from './types';

/** Village chapel: pillars for cover, a caster on the altar steps, a chest behind it. */
export const chapel: RoomDef = {
	id: 'chapel',
	name: 'room.chapel',
	area: 'village',
	size: { width: 16, depth: 18 },
	map: { x: -1, y: 1 },
	spawn: { x: 0, z: 6 },
	doors: [
		{ id: 'east', side: 'east', offset: 2, to: 'back-alley', toDoor: 'west' },
		{ id: 'south', side: 'south', offset: 0, to: 'well-yard', toDoor: 'north' },
	],
	states: {
		base: {
			label: 'Chapel',
			blocks: [
				{ id: 'pillar-1', kind: 'pillar', x: -4, z: -3, w: 1, d: 1, h: 3 },
				{ id: 'pillar-2', kind: 'pillar', x: 4, z: -3, w: 1, d: 1, h: 3 },
				{ id: 'pillar-3', kind: 'pillar', x: -4, z: 3, w: 1, d: 1, h: 3 },
				{ id: 'pillar-4', kind: 'pillar', x: 4, z: 3, w: 1, d: 1, h: 3 },
				{ id: 'altar-step', kind: 'platform', x: 0, z: -6, w: 6, d: 2, h: 0.3 },
			],
			props: [
				{ id: 'altar-chest', kind: 'chest', x: 0, z: -7.5, loot: 10 },
				{ id: 'pot-1', kind: 'pot', x: -6.5, z: -7.5, loot: 2 },
				{ id: 'pot-2', kind: 'pot', x: 6.5, z: -7.5, loot: 2 },
				{ id: 'pot-3', kind: 'pot', x: -6.5, z: 7.5, loot: 2 },
			],
			spawns: [{ id: 'caster-1', kind: 'caster', x: 0, z: -4.5 }],
			// Witness for story/ (#68): the keeper by the west pillars. Facing is a Y rotation; 0 faces south.
			npcs: [{ id: 'keeper', role: 'keeper', x: -5.5, z: -1, facing: 0.7 }],
		},
	},
};

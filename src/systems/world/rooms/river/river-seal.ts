import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'River seal',
	blocks: [
		// The castle teaser: a shut portcullis between two gate towers on the north wall. Not a door in M3a.
		{ id: 'portcullis', kind: 'wall', x: 0, z: -7.55, w: 3.6, d: 0.4, h: 3.2 },
		{ id: 'gate-tower-w', kind: 'pillar', x: -2.5, z: -7.1, w: 1.4, d: 1.3, h: 4 },
		{ id: 'gate-tower-e', kind: 'pillar', x: 2.5, z: -7.1, w: 1.4, d: 1.3, h: 4 },
		// Low stones lead up from the bridge to the seal; two tall ones frame it.
		{ id: 'aisle-w1', kind: 'rubble', x: -2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-e1', kind: 'rubble', x: 2, z: 4, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-w2', kind: 'rubble', x: -2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'aisle-e2', kind: 'rubble', x: 2, z: 1.2, w: 0.6, d: 0.6, h: 0.3 },
		{ id: 'stone-w', kind: 'pillar', x: -3.2, z: -3.2, w: 0.9, d: 0.9, h: 3 },
		{ id: 'stone-e', kind: 'pillar', x: 3.2, z: -3.2, w: 0.9, d: 0.9, h: 3 },
		// The river behind, either side of the bridge's landing.
		{ id: 'shallows-sw', kind: 'water', x: -4.9, z: 6.9, w: 5.2, d: 1.2 },
		{ id: 'shallows-se', kind: 'water', x: 4.9, z: 6.9, w: 5.2, d: 1.2 },
		{ id: 'tree-nw', kind: 'tree', x: -6, z: -5.8, w: 1.4, d: 1.4 },
		{ id: 'tree-ne', kind: 'tree', x: 6, z: -5.8, w: 1.4, d: 1.4 },
		{ id: 'tree-e', kind: 'tree', x: 6.2, z: 2.2, w: 1.2, d: 1.2 },
	],
	// The seal's id is its key in guardian/'s SEAL_KEEPERS: the troll keeps it.
	props: [
		{ id: 'river-seal', kind: 'seal-stone', x: 0, z: -2 },
		{ id: 'bank-pot-1', kind: 'pot', x: -5.6, z: 4.4, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 5.8, z: 4.8, loot: 2 },
	],
	spawns: [],
};

/**
 * The river seal on the far bank, with the castle's portcullis shut on the north wall
 * behind it: where the where-next caption points once the seal breaks (W3-01). The aisle
 * runs up from the bridge; the old ford comes in from the west. Nothing to fight.
 */
export const riverSeal: RoomDef = {
	id: 'river-seal',
	name: 'room.river-seal',
	area: 'river',
	size: { width: 16, depth: 16 },
	map: { x: 1, y: -14 },
	spawn: { x: 0, z: 6.5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'ruined-bridge', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'old-ford', toDoor: 'north' },
	],
	states: { base },
};

import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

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
	// Two on the low stones at the bridge's end, two on the low stones before the seal. They are this room's strong light, and turned down: all four at full strength hide the heir in their own colours.
	lamps: [
		{ x: -2, y: 0.3, z: 4, strength: 1.1 },
		{ x: 2, y: 0.3, z: 4, facing: Math.PI, strength: 1.1 },
		{ x: -2, y: 0.3, z: 1.2, strength: 1.1 },
		{ x: 2, y: 0.3, z: 1.2, facing: Math.PI, strength: 1.1 },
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
 * Willow scrub and reeds grown up round the seal when nobody tends it (#277): thickets crowd the
 * west side, so the way in from the old ford bends round them, and a chest lies in their lee.
 */
const overgrown = deriveState(base, {
	label: 'Scrub grown up round the seal',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	addBlocks: [
		{ id: 'thicket-w1', kind: 'tree', x: -4.4, z: -1.4, w: 1.4, d: 1.2, h: 1.2 },
		{ id: 'thicket-w2', kind: 'tree', x: -4.6, z: 1.8, w: 1.2, d: 1.4, h: 1.2 },
		{ id: 'thicket-sw', kind: 'tree', x: -3.6, z: 5, w: 1.2, d: 1, h: 1.1 },
		{ id: 'thicket-e', kind: 'tree', x: 4.4, z: 0.2, w: 1.2, d: 1.2, h: 1.2 },
		{ id: 'thicket-n', kind: 'tree', x: 5.2, z: -4.2, w: 1.2, d: 1, h: 1.1 },
	],
});

/**
 * High water, on the river's turn (#277): the river cuts a channel across the landing, a dash
 * from the bridge door, and drowns the first pair of aisle stones. The pots on the bank moved
 * up out of it, and the flood left something on the west side of the aisle.
 */
const flooded = deriveState(base, {
	label: 'The river over the landing',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	from: ['base', 'overgrown'],
	removeBlocks: ['aisle-w1', 'aisle-e1'],
	lamps: [
		{ x: -2, y: 0.3, z: 1.2, strength: 1.1 },
		{ x: 2, y: 0.3, z: 1.2, facing: Math.PI, strength: 1.1 },
	],
	addBlocks: [
		{ id: 'flood-channel', kind: 'gap', x: 0, z: 4.6, w: 16, d: 1.2 },
		{ id: 'flood-landing', kind: 'water', x: 0, z: 3.4, w: 16, d: 1.2 },
	],
	removeProps: ['bank-pot-1', 'bank-pot-2'],
	addProps: [
		{ id: 'flood-pot-1', kind: 'pot', x: -5.6, z: 3.1, loot: 2 },
		{ id: 'flood-pot-2', kind: 'pot', x: 5.4, z: 3.2, loot: 2 },
	],
});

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
	states: { base, overgrown, flooded },
};

/** Set C's prizes and lines for the river seal (#277). */
export const content: RiverRoomContent = {
	prizes: {
		// In the lee of the west thickets.
		overgrown: [prize('scrub-chest', -6.4, 2.9)],
		// Left by the flood on the west side of the aisle.
		flooded: [prize('flood-chest', -4.6, 1.6)],
	},
	notes: {
		'note.change.river-seal.overgrown': 'Scrub has grown up round the river seal.',
		'note.change.river-seal.overgrown.visited': 'Nobody tends the river seal. Scrub has grown up round it.',
		'note.change.river-seal.flooded': 'The river has cut across the landing by the seal. Dash it from the bridge.',
	},
	places: [
		{ state: 'overgrown', key: 'story.place.river-seal.overgrown', text: 'Scrub has grown up round the seal. Thickets crowd the west path.', changedNow: true },
		{ state: 'overgrown', key: 'story.place.river-seal.overgrown-2', text: 'Willow scrub hides the old stones. The seal stands in its thicket.' },
		{ state: 'flooded', key: 'story.place.river-seal.flooded', text: 'The river has cut across the landing. The first stones are under water.', changedNow: true },
		{ state: 'flooded', key: 'story.place.river-seal.flooded-2', text: 'The flood still runs across the landing. Dash it to reach the seal.' },
	],
};

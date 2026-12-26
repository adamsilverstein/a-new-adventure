import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

const base: RoomStateDef = {
	label: 'Bridge foot',
	blocks: [
		// The river along the north wall, either side of the bridge's abutment.
		{ id: 'shallows-w', kind: 'water', x: -6, z: -6.6, w: 7, d: 2.3 },
		{ id: 'shallows-e', kind: 'water', x: 6, z: -6.6, w: 7, d: 2.3 },
		{ id: 'abutment-w', kind: 'pillar', x: -1.9, z: -6.9, w: 0.6, d: 1.2, h: 1.2 },
		{ id: 'abutment-e', kind: 'pillar', x: 1.9, z: -6.9, w: 0.6, d: 1.2, h: 1.2 },
		// A cold fire ring where travellers wait their turn at the toll.
		{ id: 'fire-ring', kind: 'rubble', x: -3.5, z: 1.5, w: 1, d: 1, h: 0.25 },
		{ id: 'willow-nw', kind: 'tree', x: -8.2, z: -3.4, w: 1.6, d: 1.6 },
		{ id: 'willow-ne', kind: 'tree', x: 8.2, z: -3.6, w: 1.6, d: 1.6 },
		{ id: 'willow-sw', kind: 'tree', x: -7.8, z: 5.6, w: 1.4, d: 1.4 },
		{ id: 'alder-s', kind: 'tree', x: 1.5, z: 6.4, w: 1.2, d: 1.2 },
	],
	// On the abutment: the first lights of the bridge, seen from the road.
	lamps: [
		{ x: -1.9, y: 1.2, z: -6.7 },
		{ x: 1.9, y: 1.2, z: -6.7, facing: Math.PI },
	],
	props: [
		{ id: 'bank-pot-1', kind: 'pot', x: -4.4, z: -4.6, loot: 2 },
		{ id: 'bank-pot-2', kind: 'pot', x: 3.8, z: -4.4, loot: 2 },
		{ id: 'camp-crate', kind: 'crate', x: -5, z: 2.6, loot: 3 },
		{ id: 'camp-barrel', kind: 'barrel', x: 6.6, z: 2.4, loot: 4 },
		{ id: 'wayfarer-chest', kind: 'chest', x: 7.6, z: 6, loot: 12 },
	],
	spawns: [],
};

/**
 * The troll's garden, for a family that spared it or paid (#277): two rows of greens fenced on
 * the open ground south-east of the fire ring, flower pots along the top, and a basket of the
 * harvest at the garden gate. The rows run east-west, so the way between the doors stays open.
 */
const garden = deriveState(base, {
	label: "The troll's garden",
	// Drawn as mended, but nothing was mended here: its own caption.
	tell: { kind: 'mended', label: 'tell.garden' },
	deeds: ['spared', 'paid'],
	addBlocks: [
		{ id: 'garden-row-1', kind: 'tree', x: 4.2, z: 3.7, w: 3.2, d: 0.6, h: 0.5 },
		{ id: 'garden-row-2', kind: 'tree', x: 4.2, z: 5.3, w: 3.2, d: 0.6, h: 0.5 },
		{ id: 'garden-fence-e', kind: 'rubble', x: 6.2, z: 4.5, w: 0.2, d: 2.6, h: 0.7 },
		{ id: 'garden-trough', kind: 'rubble', x: 2.2, z: 2.9, w: 1, d: 0.5, h: 0.5 },
	],
	addProps: [
		{ id: 'garden-pot-1', kind: 'pot', x: 3.8, z: 2.5, loot: 2 },
		{ id: 'garden-pot-2', kind: 'pot', x: 5, z: 2.5, loot: 2 },
	],
});

/**
 * The troll's cairn, for a family that slew it (#277): stones piled at the bridge's foot west of
 * the north door, its club laid beside them, and an offering left in front. A garden the troll
 * kept for an earlier heir is gone to grass.
 */
const cairn = deriveState(base, {
	label: "The troll's cairn",
	// Drawn as a collapse, but no floor fell here: its own caption.
	tell: { kind: 'collapsed-floor', label: 'tell.cairn' },
	deeds: ['slain'],
	from: ['base', 'garden'],
	addBlocks: [
		{ id: 'troll-cairn', kind: 'rubble', x: -3.4, z: -3.4, w: 1.6, d: 1.4, h: 1.3 },
		{ id: 'fallen-log-club', kind: 'rubble', x: -1.9, z: -3.2, w: 0.4, d: 1.8, h: 0.3 },
	],
	addProps: [{ id: 'cairn-pot-1', kind: 'pot', x: -5.4, z: -3, loot: 2 }],
});

/**
 * The calm before the bridge, where the south bank and the islands meet: no fight,
 * a wayfarer's camp and a chest, and the bridge's abutment framing the north door.
 * Its states answer the troll: its garden, or its cairn.
 */
export const bridgeFoot: RoomDef = {
	id: 'bridge-foot',
	name: 'room.bridge-foot',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 1, y: -12 },
	spawn: { x: 0, z: 2 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'toll-house', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'otter-holt', toDoor: 'west' },
		{ id: 'north', side: 'north', offset: 0, to: 'ruined-bridge', toDoor: 'south' },
	],
	states: { base, garden, cairn },
};

/** Set C's prizes and lines for the troll's garden and cairn (#277). */
export const content: RiverRoomContent = {
	prizes: {
		// A basket of the harvest at the garden gate.
		garden: [prize('harvest-basket', 0, 4.6)],
		// An offering in front of the cairn.
		cairn: [prize('cairn-offering', -3.4, -1.3)],
	},
	notes: {
		'note.change.bridge-foot.garden.spared': 'The troll keeps a garden at the bridge foot now.',
		'note.change.bridge-foot.garden.paid': 'The troll has planted a garden at the bridge foot.',
		'note.change.bridge-foot.cairn.slain': "The troll's club lies by a cairn at the bridge foot now.",
	},
	places: [
		{ state: 'garden', key: 'story.place.bridge-foot.garden', text: 'Rows of greens grow by the fire ring. The troll has dug a garden.', changedNow: true },
		{ state: 'garden', key: 'story.place.bridge-foot.garden-2', text: "The troll's garden grows by the old camp. The greens stand in neat rows." },
		{ state: 'cairn', key: 'story.place.bridge-foot.cairn', text: "Stones are piled by the bridge foot, and the troll's club lies beside them.", changedNow: true },
		{ state: 'cairn', key: 'story.place.bridge-foot.cairn-2', text: "The troll's cairn stands at the bridge foot. Nobody takes the toll now." },
	],
};

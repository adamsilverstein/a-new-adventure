import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/** The deck, bank to bank: the troll's fight floor (its spawn's `arena`). Matches guardian/'s stand-in deck, DEV_DECK. */
export const BRIDGE_DECK = { x: 0, z: 0, w: 5, d: 22 } as const;

const base: RoomStateDef = {
	label: 'Ruined bridge',
	blocks: [
		// Rails hold the heir on the deck (a sweep's knockback stops at them); the river runs under both sides.
		{ id: 'rail-w', kind: 'wall', x: -2.65, z: 0, w: 0.3, d: 22, h: 1 },
		{ id: 'rail-e', kind: 'wall', x: 2.65, z: 0, w: 0.3, d: 22, h: 1 },
		{ id: 'river-w', kind: 'water', x: -4.775, z: 0, w: 3.95, d: 22 },
		{ id: 'river-e', kind: 'water', x: 4.775, z: 0, w: 3.95, d: 22 },
		// Abutment walls along each bank's edge close the river off: its shallows are walkable, so nothing may lead into them.
		{ id: 'abutment-sw', kind: 'wall', x: -4.7, z: 11.15, w: 4.1, d: 0.3, h: 1 },
		{ id: 'abutment-se', kind: 'wall', x: 4.7, z: 11.15, w: 4.1, d: 0.3, h: 1 },
		{ id: 'abutment-nw', kind: 'wall', x: -4.7, z: -11.15, w: 4.1, d: 0.3, h: 1 },
		{ id: 'abutment-ne', kind: 'wall', x: 4.7, z: -11.15, w: 4.1, d: 0.3, h: 1 },
		// Missing planks: a dash gap on the west half, walked round on the east.
		{ id: 'missing-1', kind: 'gap', x: -1.5, z: -6, w: 2, d: 1.4 },
		// Marked weak planks a slam breaks (block:break): the first spans the deck, so once it goes the way north is a dash.
		{ id: 'plank-1', kind: 'plank', x: 0, z: 1, w: 5, d: 1.2 },
		{ id: 'plank-2', kind: 'plank', x: 1.25, z: -3, w: 2.5, d: 1.2 },
	],
	props: [
		// Beside the troll at the foot of the deck (Adam, 2026-11-09), on the bank: paying never means stepping on to the arena. W2-04 (#278) renders it.
		{ id: 'toll-post', kind: 'toll-post', x: -3.6, z: 11.9 },
		{ id: 'bank-pot-n-1', kind: 'pot', x: -4.6, z: -11.9, loot: 2 },
		{ id: 'bank-pot-n-2', kind: 'pot', x: 4.4, z: -12, loot: 2 },
		{ id: 'bank-barrel-s', kind: 'barrel', x: 5, z: 11.9, loot: 3 },
	],
	// On the rails, their arms over the deck: the only warm light out here (#573).
	lamps: [
		{ x: -2.65, y: 1, z: 10.6 },
		{ x: 2.65, y: 1, z: 10.6, facing: Math.PI },
		{ x: -2.65, y: 1, z: -1.4 },
		{ x: 2.65, y: 1, z: -1.4, facing: Math.PI },
		{ x: -2.65, y: 1, z: -10.6 },
		{ x: 2.65, y: 1, z: -10.6, facing: Math.PI },
	],
	// The south end of the deck, as near the south door as spawn clearance allows.
	spawns: [{ id: 'troll', kind: 'guardian', x: 0, z: 5.4, arena: { ...BRIDGE_DECK } }],
};

/**
 * The troll mended its bridge for a family that spared it or paid (#277): the gap and the weak
 * planks are whole again. The troll and its post stay, and guardian/ decides how it greets the heir.
 */
const mended = deriveState(base, {
	label: 'The troll mended its bridge',
	tell: { kind: 'mended', label: 'tell.mended' },
	deeds: ['spared', 'paid'],
	removeBlocks: ['missing-1', 'plank-1', 'plank-2'],
});

/**
 * The family slew the troll and the span fell into the river with it (#277): the deck ends in
 * broken timbers a third of the way out, and the north door is gone for good. Every later heir
 * takes the old ford, which toll-house's `openedBy` opens on this state.
 */
const fallen = deriveState(base, {
	label: 'The span fell into the river',
	// Keeps the collapsed-floor look on the doors into it; only the caption names the bridge.
	tell: { kind: 'collapsed-floor', label: 'tell.fallen-bridge' },
	deeds: ['slain'],
	from: ['base', 'mended'],
	removeBlocks: ['rail-w', 'rail-e', 'missing-1', 'plank-1', 'plank-2'],
	addBlocks: [
		// What's left of the deck, rail to rail, ending in the timbers that broke.
		{ id: 'rail-w-s', kind: 'wall', x: -2.65, z: 6.7, w: 0.3, d: 8.6, h: 1 },
		{ id: 'rail-e-s', kind: 'wall', x: 2.65, z: 6.7, w: 0.3, d: 8.6, h: 1 },
		{ id: 'fallen-log-s', kind: 'rubble', x: 0, z: 2.6, w: 5.6, d: 0.5, h: 0.45 },
		// The river runs through where the span was, round two stumps of its piers.
		// As wide as the rails were, so no strip of dry floor is left between it and the river (#688).
		{ id: 'span-river', kind: 'water', x: 0, z: -2.65, w: 5.6, d: 10.5 },
		{ id: 'stump-pier-1', kind: 'pillar', x: -1.2, z: -1, w: 0.7, d: 0.7, h: 0.8 },
		{ id: 'stump-pier-2', kind: 'pillar', x: 1.3, z: -5.2, w: 0.7, d: 0.7, h: 0.6 },
		// The north end's stub, seen across the water.
		{ id: 'fallen-log-n', kind: 'rubble', x: 0, z: -8.15, w: 5.6, d: 0.5, h: 0.45 },
		{ id: 'rail-w-n', kind: 'wall', x: -2.65, z: -9.6, w: 0.3, d: 2.9, h: 1 },
		{ id: 'rail-e-n', kind: 'wall', x: 2.65, z: -9.6, w: 0.3, d: 2.9, h: 1 },
	],
	// The north bank is out of reach now, so its pots stand on the stub instead.
	removeProps: ['toll-post', 'bank-pot-n-1', 'bank-pot-n-2'],
	addProps: [
		{ id: 'stub-pot-1', kind: 'pot', x: -1.7, z: 9.4, loot: 2 },
		{ id: 'stub-pot-2', kind: 'pot', x: -1.6, z: 4, loot: 2 },
	],
	spawns: [],
	lamps: [
		{ x: -2.65, y: 1, z: 10.6 },
		{ x: 2.65, y: 1, z: 10.6, facing: Math.PI },
		{ x: 2.65, y: 1, z: 3, facing: Math.PI },
		{ x: -2.65, y: 1, z: -10.6 },
	],
	blockedDoors: ['north'],
});

/**
 * The troll's bridge. A long, narrow deck runs bank to bank between rails, with the river
 * under both sides; the 2 m banks at each end are off the deck, so walking off it while
 * the troll sits spares it. The weak planks and the gap match the deck guardian/ tuned
 * the fight on (#271). The toll post stands on the south bank beside the deck's end.
 */
export const ruinedBridge: RoomDef = {
	id: 'ruined-bridge',
	name: 'room.ruined-bridge',
	area: 'river',
	size: { width: 14, depth: 26 },
	map: { x: 1, y: -13 },
	spawn: { x: 0, z: 11.5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'bridge-foot', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'river-seal', toDoor: 'south' },
	],
	states: { base, mended, fallen },
};

/** Set C's prizes and lines for the bridge chain (#277). */
export const content: RiverRoomContent = {
	prizes: {
		// The troll's tools and spare coins by the new planks: the banks are too narrow for a chest that doesn't block them,
		// so a wary troll's toll stands between a stranger and it.
		mended: [prize('mending-box', -1.4, 8)],
		// What the troll kept under its bridge, washed up on the broken end.
		fallen: [prize('troll-hoard', 1, 4.8)],
	},
	notes: {
		'note.change.ruined-bridge.mended.spared': 'I spared the troll, and it mended its bridge. Not a plank is missing now.',
		'note.change.ruined-bridge.mended.paid': "I paid the troll's toll. It has mended the bridge since.",
		'note.change.ruined-bridge.fallen.slain': 'I felled the troll, and its bridge fell with it. Take the old ford now.',
		// A deed on a bridge that was mended already changes no room; generation/ adds these instead (#340).
		'note.deed.ruined-bridge.spared': 'I fought the troll and spared it. Its bridge is still mended.',
		'note.deed.ruined-bridge.paid': "I paid the troll's toll, and crossed its mended bridge.",
	},
	places: [
		{ state: 'mended', key: 'story.place.ruined-bridge.mended', text: 'The bridge is whole again. New planks fill every gap in the deck.', changedNow: true },
		{ state: 'mended', key: 'story.place.ruined-bridge.mended-2', text: 'The troll keeps its bridge in good repair. Not a plank is loose.' },
		{ state: 'fallen', key: 'story.place.ruined-bridge.fallen', text: 'The span has fallen into the river. The deck ends in broken timbers.', changedNow: true },
		{ state: 'fallen', key: 'story.place.ruined-bridge.fallen-2', text: 'The broken bridge stands empty. The river runs where the span was.' },
	],
};

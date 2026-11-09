import type { RoomDef, RoomStateDef } from '../types';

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
	// The south end of the deck, as near the south door as spawn clearance allows.
	spawns: [{ id: 'troll', kind: 'guardian', x: 0, z: 5.4, arena: { ...BRIDGE_DECK } }],
};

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
	states: { base },
};

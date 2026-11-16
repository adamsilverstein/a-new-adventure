import type { RoomDef } from '../world/rooms';
import { DEV_DECK } from './tuning';

/**
 * A stand-in for ruined-bridge's deck until set C (#269) lays out the real
 * one: a long, narrow deck with a dash gap where planks are missing and two
 * weak planks a slam can break. Used by the troll's tests and fight sim.
 */
export const testDeck: RoomDef = {
	id: 'test-deck',
	name: 'room.ruined-bridge',
	area: 'river',
	size: { width: 14, depth: 26 },
	spawn: { x: 0, z: 12 },
	doors: [],
	states: {
		base: {
			label: 'Test deck',
			blocks: [
				{ id: 'missing-1', kind: 'gap', x: -1.5, z: -6, w: 2, d: 1.4 },
				{ id: 'plank-1', kind: 'plank', x: 0, z: 1, w: 5, d: 1.2 },
				{ id: 'plank-2', kind: 'plank', x: 1.25, z: -3, w: 2.5, d: 1.2 },
			],
			// Beside the deck's south end, on the bank, as in ruined-bridge.
			props: [{ id: 'toll-post', kind: 'toll-post', x: -3.6, z: 11.9 }],
			spawns: [{ id: 'troll', kind: 'guardian', x: 0, z: 8, arena: { ...DEV_DECK } }],
		},
	},
};

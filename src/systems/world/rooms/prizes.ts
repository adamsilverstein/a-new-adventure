import type { RoomId, RoomStateId } from '@core/types';
import { RIVER_PRIZES } from './river';
import type { PropDef, RoomDef } from './types';

/** Coins in a detour prize. A normal chest holds 12 (loot/'s CHEST_LOOT); deeper rooms pay a little more. */
const NEAR = 12;
const DEEP = 15;

const prize = (id: string, x: number, z: number, loot: number): PropDef => ({ id: `prize-${id}`, kind: 'chest', x, z, loot, prize: true });
const pot = (id: string, x: number, z: number, loot: number): PropDef => ({ id, kind: 'pot', x, z, loot });

/**
 * One prize per changed forest state (QA H2, #112): what going to look at the
 * change pays. Each is a chest, so it pays once and stays open, with a glint
 * (world/build.ts) that reads from the door the heir comes in by. Where a state
 * pays less per run than base, a pot stack nearby makes up the difference.
 *
 * Kept apart from the room files, like variants.ts, so the rooms' authors and
 * this table don't edit the same lines. A chained state has its own prize; an
 * unopened one from the state before does not carry over.
 */
export const PRIZES: Record<RoomId, Record<RoomStateId, PropDef[]>> = {
	'forest-edge': {
		// Berries the brambles hid, and a forager's basket; pots make up the trail's loss.
		overgrown: [prize('bramble-basket', 4, 1.2, NEAR), pot('berry-pot-1', 5.6, 4.4, 2), pot('berry-pot-2', 6.6, 4.8, 2)],
		// The burn opened a charcoal-burner's cache by the stumps.
		scorched: [prize('charcoal-cache', 6.2, 4.2, NEAR), pot('ash-pot-3', 4.8, 5, 2)],
	},
	'bramble-path': {
		// What the hedges had grown over, open now the stumps are bare; pots for the lost bramble loot.
		scorched: [prize('hedge-cache', -1.8, 1.2, NEAR), pot('stump-pot-1', -1.8, 2.3, 2), pot('stump-pot-2', -2.9, 2.1, 2)],
		overgrown: [prize('thorn-cache', -5.8, 4.7, NEAR)],
	},
	'ember-hollow': {
		cleared: [prize('cutters-crate', 0.2, -4.3, NEAR)],
		// An offering left at the cairn by the sunk floor.
		collapsed: [prize('cairn-offering', 0.2, 0.7, NEAR)],
	},
	'mossy-bridge': {
		// Washed up on the new ford.
		flooded: [prize('ford-wreck', -1.8, -0.8, NEAR)],
		collapsed: [prize('bank-cache', -10.3, -3.3, NEAR)],
	},
	'woodcutter-camp': {
		cleared: [prize('woodcutters-crate', 5.7, 6.2, NEAR)],
		// Left behind when the woodcutters fled.
		scorched: [prize('fled-strongbox', 6.2, -4.8, NEAR)],
	},
	'fallen-oak': {
		cleared: [prize('sawyers-box', -4.8, 1.7, NEAR)],
		overgrown: [prize('crown-nest', -7.3, 1.7, NEAR)],
	},
	'swarm-hive': {
		// Honey and wax where the hive tree burned out.
		scorched: [prize('hive-hoard', 1.2, 3.2, NEAR)],
		overgrown: [prize('second-hive-hoard', 4.7, 5.2, NEAR)],
	},
	'mushroom-ring': {
		overgrown: [prize('ring-offering', -3.3, 2.7, NEAR)],
		scorched: [prize('ash-offering', -3.8, 3.2, NEAR)],
	},
	'hunter-blind': {
		// The hunters' stash, out of the burned blind.
		scorched: [prize('hunters-stash', -2.3, 0.2, NEAR)],
		overgrown: [prize('thorn-snare-box', 4.7, 2.2, NEAR)],
	},
	'sunken-path': {
		flooded: [prize('ditch-wreck', 1.7, 2.7, DEEP)],
		// Spilled from the caved-in bend; a pot covers the lost one.
		collapsed: [prize('bend-spill', 6.8, 2.7, DEEP), pot('bend-pot', 8, 2.9, 2)],
	},
	'old-shrine': {
		overgrown: [prize('stone-offering', -5.3, 0.2, DEEP)],
		cleared: [prize('family-offering', 1.7, 0.2, DEEP)],
	},
	'thorn-maze': {
		scorched: [prize('burned-hedge-cache', 1.2, 4.7, DEEP)],
		overgrown: [prize('maze-cache', -1.3, 5.2, DEEP)],
	},
	'stag-approach': {
		// Under the fallen tree's roots.
		fallen: [prize('root-hoard', 1.7, 4.2, DEEP)],
		flooded: [prize('dam-wreck', 6.2, 6.7, DEEP)],
	},
	'guardian-glade': {
		scorched: [prize('glade-cache', -6.3, 5.2, DEEP)],
		// Clear of the thicket and the lane's stone on every side: an heir caught between them stood still in the stag's way (#705).
		overgrown: [prize('thicket-cache', 3.9, 5.3, DEEP)],
	},
	'seal-stone': {
		overgrown: [prize('seal-offering', -6.3, 6.2, DEEP)],
		cleared: [prize('pilgrims-offering', 3.2, 0.7, DEEP)],
	},
	// River prizes live in each room's own file (river/content.ts).
	...RIVER_PRIZES,
};

/** Add each state's prize props. Returns new objects; inputs are untouched. */
export function withPrizes(rooms: Record<RoomId, RoomDef>, prizes: Record<RoomId, Record<RoomStateId, PropDef[]>> = PRIZES): Record<RoomId, RoomDef> {
	const out: Record<RoomId, RoomDef> = {};
	for (const [id, room] of Object.entries(rooms)) {
		const add = prizes[id];
		if (!add) {
			out[id] = room;
			continue;
		}
		const states = { ...room.states };
		for (const [stateId, props] of Object.entries(add)) {
			const state = states[stateId];
			if (state) states[stateId] = { ...state, props: [...state.props, ...props] };
		}
		out[id] = { ...room, states };
	}
	return out;
}

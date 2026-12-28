import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Hunter\'s blind',
	blocks: [
		// West hide: island x -12..-7.5, z -1.5..1.5, with a ditch on its open sides. No further north and no further south:
		// on a phone the hearts or the stick would cover its caster (#710).
		{ id: 'ditch-w-east', kind: 'gap', x: -6.75, z: 0.25, w: 1.5, d: 6.5 },
		{ id: 'ditch-w-north', kind: 'gap', x: -9.75, z: -2.25, w: 4.5, d: 1.5 },
		{ id: 'ditch-w-south', kind: 'gap', x: -9.75, z: 2.25, w: 4.5, d: 1.5 },
		{ id: 'hide-w', kind: 'platform', x: -11.4, z: 0, w: 0.6, d: 2.4, h: 1 },
		// East hide: island x 7.5..12, z -3..0, so its caster isn't under the Attack button once the heir is past it.
		{ id: 'ditch-e-west', kind: 'gap', x: 6.75, z: -1.5, w: 1.5, d: 6.5 },
		{ id: 'ditch-e-north', kind: 'gap', x: 9.75, z: -3.75, w: 4.5, d: 1.5 },
		{ id: 'ditch-e-south', kind: 'gap', x: 9.75, z: 0.75, w: 4.5, d: 1.5 },
		{ id: 'hide-e', kind: 'platform', x: 11.4, z: -1.5, w: 0.6, d: 2.4, h: 1 },
		// Cover: staggered trunks either side of the straight path, each blocking one hide's line of fire.
		{ id: 'tree-1', kind: 'tree', x: -2, z: 3, w: 1, d: 1 },
		{ id: 'tree-2', kind: 'tree', x: 2.2, z: 1.2, w: 1, d: 1 },
		{ id: 'tree-3', kind: 'tree', x: -2.4, z: -1.6, w: 1, d: 1 },
		{ id: 'tree-4', kind: 'tree', x: 2, z: -4, w: 1, d: 1 },
		{ id: 'tree-5', kind: 'tree', x: -4.5, z: 5.5, w: 1.2, d: 1.2 },
		{ id: 'tree-6', kind: 'tree', x: 4.6, z: -6, w: 1.2, d: 1.2 },
		// Corner thickets frame the room.
		{ id: 'tree-sw', kind: 'tree', x: -10.5, z: 6.5, w: 1.4, d: 1.4 },
		{ id: 'tree-ne', kind: 'tree', x: 10.5, z: -6.5, w: 1.4, d: 1.4 },
		{ id: 'tree-nw', kind: 'tree', x: -9, z: -6.6, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'hide-chest', kind: 'chest', x: -10.2, z: 0, rotation: Math.PI / 2, loot: 12 },
		{ id: 'hide-pot-e', kind: 'pot', x: 10.4, z: -2.6, loot: 3 },
		{ id: 'hide-pot-e2', kind: 'pot', x: 10.6, z: -0.4, loot: 3 },
		{ id: 'pot-1', kind: 'pot', x: -1.2, z: 3.8, loot: 1 },
		{ id: 'pot-2', kind: 'pot', x: 3, z: 1.8, loot: 1 },
		{ id: 'crate-1', kind: 'crate', x: 6.5, z: -6.2, loot: 3 },
		{ id: 'crate-2', kind: 'crate', x: -6, z: 6.4, loot: 3 },
	],
	spawns: [
		{ id: 'caster-w', kind: 'caster', x: -8.8, z: 0.8 },
		{ id: 'caster-e', kind: 'caster', x: 9.5, z: -1.5 },
		{ id: 'rusher-1', kind: 'rusher', x: 0.5, z: 0 },
	],
};


/** Fire took the hides and the trees in the middle; the casters fled and two rushers moved in. Open melee where the cover was. */
const scorched = deriveState(base, {
	label: 'Fire took the hunters\' blind',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	deeds: ['fought', 'smashed'],
	removeBlocks: ['tree-1', 'tree-2', 'tree-3', 'tree-4', 'hide-w', 'hide-e'],
	addBlocks: [
		{ id: 'stump-1', kind: 'rubble', x: -2, z: 3, w: 0.8, d: 0.8, h: 0.4 },
		{ id: 'stump-2', kind: 'rubble', x: 2.2, z: 1.2, w: 0.8, d: 0.8, h: 0.4 },
		{ id: 'stump-3', kind: 'rubble', x: -2.4, z: -1.6, w: 0.8, d: 0.8, h: 0.4 },
		{ id: 'stump-4', kind: 'rubble', x: 2, z: -4, w: 0.8, d: 0.8, h: 0.4 },
	],
	spawns: [
		{ id: 'rusher-1', kind: 'rusher', x: 0.5, z: 0 },
		{ id: 'rusher-2', kind: 'rusher', x: 5, z: -3 },
	],
});

/** Thorns and saplings over the burn, and one caster back in the east hide: cover is thin and has to be cut. */
const overgrown = deriveState(scorched, {
	label: 'Thorns grew back over the burn',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	from: ['scorched'],
	minGeneration: 3,
	deeds: ['visited', 'time', 'died'],
	addBlocks: [
		{ id: 'sapling-1', kind: 'tree', x: -5, z: 1.5, w: 0.6, d: 0.6, h: 1.6 },
		{ id: 'sapling-2', kind: 'tree', x: 4.5, z: -1.5, w: 0.6, d: 0.6, h: 1.6 },
	],
	addProps: [
		{ id: 'bramble-1', kind: 'bramble', x: -2.8, z: 3.4 },
		{ id: 'bramble-2', kind: 'bramble', x: 3, z: 1.6 },
		{ id: 'bramble-3', kind: 'bramble', x: -3.2, z: -1.4 },
		{ id: 'bramble-4', kind: 'bramble', x: 2.9, z: -3.6 },
	],
	spawns: [
		{ id: 'rusher-1', kind: 'rusher', x: 0.5, z: 0 },
		{ id: 'caster-e', kind: 'caster', x: 9.5, z: -1.5 },
	],
});

/**
 * Branch B's fight: two casters in hunters' hides, islands against the side walls
 * ringed by a 1.5 m ditch, so the heir dashes over to reach them (enemies can't
 * cross gaps). Trees down the middle stop their shots, so the room teaches
 * moving from cover to cover. A rusher in the open keeps the heir from waiting
 * it out. The west hide holds a chest for whoever clears it.
 */
export const hunterBlind: RoomDef = {
	id: 'hunter-blind',
	name: 'room.hunter-blind',
	area: 'forest',
	size: { width: 24, depth: 16 },
	map: { x: 0, y: -3 },
	spawn: { x: 0, z: 6.5 },
	dangerDelay: 1,
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'woodcutter-camp', toDoor: 'north-west' },
		{ id: 'north', side: 'north', offset: 0, to: 'sunken-path', toDoor: 'south' },
	],
	states: {
		base,
		scorched,
		overgrown,
	},
};

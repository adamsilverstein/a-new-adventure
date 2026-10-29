import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Thorn maze',
	blocks: [
		// South hedge (z 5): open at both ends, brambles plug the middle.
		{ id: 'hedge-s-w', kind: 'wall', x: -5.75, z: 5, w: 8.5, d: 1, h: 1.4 },
		{ id: 'hedge-s-e', kind: 'wall', x: 5.75, z: 5, w: 8.5, d: 1, h: 1.4 },
		// Cover in the middle band.
		{ id: 'stub-w', kind: 'wall', x: -4.5, z: 0.5, w: 1, d: 3, h: 1.4 },
		{ id: 'stub-e', kind: 'wall', x: 4.5, z: -0.5, w: 1, d: 3, h: 1.4 },
		// North hedge (z -4): open either side of a solid middle.
		{ id: 'hedge-n-w', kind: 'wall', x: -10, z: -4, w: 6, d: 1, h: 1.4 },
		{ id: 'hedge-n-mid', kind: 'wall', x: 0, z: -4, w: 8, d: 1, h: 1.4 },
		{ id: 'hedge-n-e', kind: 'wall', x: 10, z: -4, w: 6, d: 1, h: 1.4 },
		// The alcove's west side, north-east corner.
		{ id: 'hedge-alcove', kind: 'wall', x: 9, z: -9.5, w: 1, d: 5, h: 1.4 },
		// Old trees in the corners and along the walls.
		{ id: 'tree-sw', kind: 'tree', x: -11, z: 10, w: 1.4, d: 1.4 },
		{ id: 'tree-se', kind: 'tree', x: 11, z: 9.6, w: 1.4, d: 1.4 },
		{ id: 'tree-mid-w', kind: 'tree', x: -10.5, z: -0.5, w: 1.2, d: 1.2 },
		{ id: 'tree-mid-e', kind: 'tree', x: 10.8, z: 1.2, w: 1.2, d: 1.2 },
		{ id: 'tree-nw', kind: 'tree', x: -10.5, z: -10, w: 1.4, d: 1.4 },
		{ id: 'tree-n', kind: 'tree', x: -4.5, z: -9.8, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'bramble-s-1', kind: 'bramble', x: -1, z: 5 },
		{ id: 'bramble-s-2', kind: 'bramble', x: 0, z: 5 },
		{ id: 'bramble-s-3', kind: 'bramble', x: 1, z: 5 },
		{ id: 'bramble-alcove-1', kind: 'bramble', x: 10.2, z: -6.6 },
		{ id: 'bramble-alcove-2', kind: 'bramble', x: 11.2, z: -6.6 },
		{ id: 'bramble-alcove-3', kind: 'bramble', x: 12.2, z: -6.6 },
		{ id: 'alcove-chest', kind: 'chest', x: 11.2, z: -10, loot: 12 },
		{ id: 'pot-ante-w', kind: 'pot', x: -8, z: 7, loot: 1 },
		{ id: 'pot-ante-e', kind: 'pot', x: 8, z: 7.4, loot: 1 },
		{ id: 'pot-mid-1', kind: 'pot', x: -5.5, z: 2.5, loot: 2 },
		{ id: 'pot-mid-2', kind: 'pot', x: 5.5, z: -2.5, loot: 2 },
		{ id: 'crate-nw', kind: 'crate', x: -11.8, z: -7, loot: 3 },
		{ id: 'barrel-nw', kind: 'barrel', x: -11.6, z: -5.8, loot: 3 },
	],
	spawns: [
		{ id: 'caster-1', kind: 'caster', x: 0, z: -1 },
		{ id: 'rusher-w', kind: 'rusher', x: -8, z: 1 },
		{ id: 'rusher-e', kind: 'rusher', x: 8, z: -1 },
	],
};


/** Fire burned the middle of the south hedge and the alcove brambles: the shortcut and the chest lie open. */
const scorched = deriveState(base, {
	label: 'Fire burned through the south hedge',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	deeds: ['fought', 'smashed'],
	removeBlocks: ['hedge-s-w', 'hedge-s-e'],
	removeProps: ['bramble-s-1', 'bramble-s-2', 'bramble-s-3', 'bramble-alcove-1', 'bramble-alcove-2', 'bramble-alcove-3'],
	addBlocks: [
		{ id: 'hedge-s-w-burnt', kind: 'wall', x: -8, z: 5, w: 4, d: 1, h: 1.4 },
		{ id: 'hedge-s-e-burnt', kind: 'wall', x: 8, z: 5, w: 4, d: 1, h: 1.4 },
		{ id: 'char-1', kind: 'rubble', x: -4.5, z: 5, w: 0.8, d: 0.8, h: 0.4 },
		{ id: 'char-2', kind: 'rubble', x: 3.8, z: 5.2, w: 0.8, d: 0.8, h: 0.4 },
	],
});

/** Thorns closed the south hedge's west end and the north hedge's west opening: the long way is longer, the brambles more worth cutting. */
const overgrown = deriveState(base, {
	label: 'Thorns closed the west paths',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	from: ['base', 'scorched'],
	deeds: ['visited', 'time', 'died'],
	addBlocks: [{ id: 'hedge-s-wend', kind: 'wall', x: -11.5, z: 5, w: 3, d: 1, h: 1.4 }],
	addProps: [
		{ id: 'bramble-n-1', kind: 'bramble', x: -6.5, z: -4 },
		{ id: 'bramble-n-2', kind: 'bramble', x: -5.5, z: -4 },
		{ id: 'bramble-n-3', kind: 'bramble', x: -4.5, z: -4 },
	],
});

/**
 * Where the branches meet. Both south doors open into one antechamber; the doors sit
 * in the camera-side wall, so the tell board between them carries the other branch's
 * change and the way north. Two
 * low thorn hedges split the room into three bands. Each hedge has a long way
 * round and a bramble plug the heir can cut or burn for a shortcut, so the Ember
 * spell pays off here. The middle band is the last fight before the guardian:
 * a caster with hedge stubs for cover and a rusher on each flank. Brambles also
 * seal an alcove with a chest in the north-east corner.
 *
 * Hedges are `wall` blocks 1.4 m high: low enough to see over, solid to shots.
 */
export const thornMaze: RoomDef = {
	id: 'thorn-maze',
	name: 'room.thorn-maze',
	area: 'forest',
	size: { width: 26, depth: 24 },
	map: { x: 1, y: -6 },
	spawn: { x: -4, z: 10.5 },
	tellBoard: { x: 0, z: 8 },
	doors: [
		{ id: 'south-east', side: 'south', offset: 4, to: 'mushroom-ring', toDoor: 'north' },
		{ id: 'south-west', side: 'south', offset: -4, to: 'old-shrine', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'stag-approach', toDoor: 'south' },
	],
	states: {
		base,
		scorched,
		overgrown,
	},
};

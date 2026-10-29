import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

/**
 * A rotten log across the clearing hides a chest.
 *
 * Tests reading a weak spot: the fallen oak bars the way north, so the heir goes round its
 * crown past a rusher. At the root end the trunk is rotten, low enough to show the chest
 * behind it, and three hits break it open, like the village's cracked wall.
 */
const base: RoomStateDef = {
	label: 'Fallen oak',
	blocks: [
		// The trunk, lying east-west; the way round is past its crown at the west end.
		{ id: 'oak-trunk', kind: 'tree', x: -1.25, z: 0, w: 10.5, d: 1.4, h: 1.6 },
		{ id: 'oak-roots', kind: 'tree', x: 8.6, z: -1.5, w: 2.8, d: 5 },
		// The hollow behind the rotten section, closed on its other sides.
		{ id: 'hollow-w', kind: 'tree', x: 3.7, z: -2.15, w: 0.6, d: 3.5, h: 1.6 },
		{ id: 'hollow-n', kind: 'tree', x: 5.6, z: -3.9, w: 4.4, d: 0.6, h: 1.6 },
		{ id: 'oak-nw', kind: 'tree', x: -6, z: -5.5, w: 1.6, d: 1.6 },
	],
	props: [
		{ id: 'rotten-log', kind: 'rotten-log', x: 5.5, z: 0 },
		{ id: 'oak-chest', kind: 'hidden-chest', x: 5.5, z: -2.2, loot: 20 },
		{ id: 'crown-bramble', kind: 'bramble', x: -8.3, z: 0 },
		{ id: 'trunk-pot-1', kind: 'pot', x: -3, z: 1.6, loot: 2 },
		{ id: 'trunk-pot-2', kind: 'pot', x: -1, z: 1.7, loot: 2 },
		{ id: 'roots-crate', kind: 'crate', x: 8.8, z: 2.4, loot: 3 },
		{ id: 'north-pot', kind: 'pot', x: -3.5, z: -6.5, loot: 2 },
	],
	spawns: [
		{ id: 'crown-rusher', kind: 'rusher', x: -6, z: 3.5 },
		{ id: 'north-rusher', kind: 'rusher', x: 6.5, z: -6.2 },
	],
};

/** Woodcutters sawed a way through the trunk, so the path north runs straight between the doors. */
const cleared = deriveState(base, {
	label: 'A way was sawn through the trunk',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	deeds: ['smashed', 'fought'],
	removeBlocks: ['oak-trunk'],
	addBlocks: [
		{ id: 'trunk-w', kind: 'tree', x: -4.75, z: 0, w: 3.5, d: 1.4, h: 1.6 },
		{ id: 'trunk-e', kind: 'tree', x: 2, z: 0, w: 4, d: 1.4, h: 1.6 },
	],
	addProps: [{ id: 'cut-crate', kind: 'crate', x: -1.5, z: 2.6, loot: 3 }],
});

/** Brambles filled the cut and the crown: both ways north need a smash now. */
const overgrown = deriveState(cleared, {
	label: 'Brambles filled the cut and the crown',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	from: ['cleared'],
	deeds: ['visited', 'time', 'died'],
	addProps: [
		{ id: 'cut-bramble-0', kind: 'bramble', x: -2.55, z: 0 },
		{ id: 'cut-bramble-1', kind: 'bramble', x: -1.65, z: 0, loot: 2 },
		{ id: 'cut-bramble-2', kind: 'bramble', x: -0.75, z: 0 },
		{ id: 'crown-bramble-w', kind: 'bramble', x: -9.25, z: 0 },
		{ id: 'crown-bramble-e', kind: 'bramble', x: -7, z: 0, loot: 1 },
	],
});

export const fallenOak: RoomDef = {
	id: 'fallen-oak',
	name: 'room.fallen-oak',
	area: 'forest',
	size: { width: 20, depth: 16 },
	map: { x: 2, y: -3 },
	spawn: { x: 0, z: 5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'woodcutter-camp', toDoor: 'north-east' },
		{ id: 'north', side: 'north', offset: 0, to: 'swarm-hive', toDoor: 'south' },
	],
	states: { base, cleared, overgrown },
};

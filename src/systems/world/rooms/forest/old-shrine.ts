import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';

const base: RoomStateDef = {
	label: 'Old shrine',
	blocks: [
		// Stone ring round (0, -1.5), radius 4. North arc: tall stones, with a gap for the north path.
		{ id: 'stone-n1', kind: 'pillar', x: -3.46, z: -3.5, w: 0.8, d: 0.8, h: 2.4 },
		{ id: 'stone-n2', kind: 'pillar', x: -1.37, z: -5.26, w: 0.8, d: 0.8, h: 2.8 },
		{ id: 'stone-n3', kind: 'pillar', x: 1.37, z: -5.26, w: 0.8, d: 0.8, h: 2.8 },
		{ id: 'stone-n4', kind: 'pillar', x: 3.46, z: -3.5, w: 0.8, d: 0.8, h: 2.4 },
		// South arc: fallen stones, low and wide open at the front.
		{ id: 'stone-s1', kind: 'rubble', x: 3.76, z: -0.13, w: 1, d: 0.7, h: 0.5 },
		{ id: 'stone-s2', kind: 'rubble', x: 2, z: 1.96, w: 0.9, d: 0.8, h: 0.4 },
		{ id: 'stone-s3', kind: 'rubble', x: -2, z: 1.96, w: 0.9, d: 0.8, h: 0.4 },
		{ id: 'stone-s4', kind: 'rubble', x: -3.76, z: -0.13, w: 1, d: 0.7, h: 0.5 },
		// Plinth behind the chest.
		{ id: 'plinth', kind: 'platform', x: 0, z: -3.3, w: 2.4, d: 0.8, h: 0.5 },
		// A spring in the south-west corner, and old trees round the clearing.
		{ id: 'spring', kind: 'water', x: -5.8, z: 4.6, w: 4, d: 3 },
		{ id: 'tree-nw', kind: 'tree', x: -7, z: -6, w: 1.4, d: 1.4 },
		{ id: 'tree-ne', kind: 'tree', x: 6.8, z: -5.8, w: 1.4, d: 1.4 },
		{ id: 'tree-e', kind: 'tree', x: 7.2, z: 1.5, w: 1.2, d: 1.2 },
		{ id: 'tree-w', kind: 'tree', x: -7.4, z: -1, w: 1.2, d: 1.2 },
		{ id: 'tree-se', kind: 'tree', x: 5.6, z: 6.2, w: 1.2, d: 1.2 },
	],
	props: [
		{ id: 'stash-chest', kind: 'stash-chest', x: 0, z: -2.2 },
		// Old offerings by the stones.
		{ id: 'offering-pot-1', kind: 'pot', x: -4.6, z: -4.6, loot: 2 },
		{ id: 'offering-pot-2', kind: 'pot', x: 4.6, z: -4.6, loot: 2 },
		{ id: 'pot-spring', kind: 'pot', x: -3.2, z: 5.6, loot: 1 },
		{ id: 'crate-east', kind: 'crate', x: 7, z: -2.6, loot: 3 },
	],
	spawns: [],
};


/** Brambles choke the north gap in the ring and the spring spreads: the way on goes round the stones. */
const overgrown = deriveState(base, {
	label: 'Brambles closed the stone ring',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	removeBlocks: ['spring'],
	addBlocks: [{ id: 'spring-wide', kind: 'water', x: -5, z: 4.4, w: 6, d: 4.4 }],
	addProps: [
		{ id: 'bramble-n1', kind: 'bramble', x: -0.5, z: -5.4 },
		{ id: 'bramble-n2', kind: 'bramble', x: 0.5, z: -5.4 },
		{ id: 'bramble-w', kind: 'bramble', x: -5, z: -2.4 },
	],
});

/** The family cut the brambles and stacked the fallen stones aside, leaving offerings by the chest. */
const cleared = deriveState(overgrown, {
	label: 'The family cleared the shrine',
	tell: { kind: 'cleared', label: 'tell.cleared' },
	from: ['overgrown'],
	minGeneration: 3,
	deeds: ['smashed', 'fought', 'died'],
	removeProps: ['bramble-n1', 'bramble-n2', 'bramble-w'],
	removeBlocks: ['stone-s1', 'stone-s2', 'stone-s3', 'stone-s4'],
	addBlocks: [{ id: 'stone-stack', kind: 'rubble', x: -5.6, z: -3.6, w: 1.2, d: 0.8, h: 0.7 }],
	addProps: [
		{ id: 'offering-pot-3', kind: 'pot', x: -1.8, z: -3.3, loot: 3 },
		{ id: 'offering-pot-4', kind: 'pot', x: 1.8, z: -3.3, loot: 3 },
	],
});

/**
 * The family stash, and branch B's reward after the hides and ditches. A ruined
 * ring of standing stones sits on the path between the doors, so every heir walks
 * through it; the crest-locked chest waits in the middle, facing the south door
 * and the camera. Tall stones stand only on the north arc and the south arc is
 * low and open, so the camera push-in, the heir's kneel and the grandfather's
 * flicker (generation/, #70) all read with nothing in the way. No enemies: the
 * moment should be quiet.
 */
export const oldShrine: RoomDef = {
	id: 'old-shrine',
	name: 'room.old-shrine',
	area: 'forest',
	size: { width: 18, depth: 16 },
	map: { x: 0, y: -5 },
	spawn: { x: 0, z: 6.5 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'sunken-path', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'thorn-maze', toDoor: 'south-west' },
	],
	states: {
		base,
		overgrown,
		cleared,
	},
};

import { deriveState } from '../derive';
import type { PropDef, RoomDef, RoomStateDef } from '../types';

/**
 * A narrow way choked with brambles.
 *
 * Tests a route choice in sight of both doors: a bramble hedge splits the way, the open north
 * lane has two rushers, the south lane is three bramble hedges to dash-smash through with
 * a chest between them. Ember burns the hedges later.
 */
const base: RoomStateDef = {
	label: 'Bramble path',
	blocks: [
		{ id: 'lane-oak', kind: 'tree', x: -2.5, z: -4.8, w: 1.2, d: 1.2 },
	],
	props: [
		// The divider is a bramble hedge too, not a solid block: enemies have no pathfinding, so a solid
		// divider left the lane rushers stuck behind it whenever the heir took the south lane (QA P7).
		// Rushers push through brambles; the heir smashes through or goes round the ends.
		...divider(),
		// Three hedges wall to divider across the south lane.
		...hedge('w', -4),
		...hedge('m', 0),
		...hedge('e', 4),
		{ id: 'thicket-chest', kind: 'chest', x: 2, z: 3.2, loot: 12 },
		{ id: 'pot-w', kind: 'pot', x: -8, z: -4.5, loot: 2 },
		{ id: 'pot-e', kind: 'pot', x: 8.5, z: 4.5, loot: 2 },
		{ id: 'crate-e', kind: 'crate', x: 9.5, z: -4.6, loot: 3 },
	],
	// Out of aggro range from the west door, so the heir can pick a lane first.
	spawns: [
		{ id: 'lane-rusher-1', kind: 'rusher', x: 1, z: -4 },
		{ id: 'lane-rusher-2', kind: 'rusher', x: 4, z: -3.5 },
	],
};

/** A fight here set the hedges alight: the middle hedge is gone, the others are gap-toothed. */
const scorched = deriveState(base, {
	label: 'The hedges burned down to stumps',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	// Smashing the hedges counts too: generation/ scores each bramble broken as a smash.
	deeds: ['fought', 'smashed'],
	removeProps: [...hedge('m', 0).map((p) => p.id), ...['w', 'e'].flatMap((tag) => [1, 3, 5].map((i) => `hedge-${tag}-${i}`))],
	addBlocks: [
		{ id: 'char-1', kind: 'rubble', x: 0, z: 1.2, w: 0.5, d: 0.5, h: 0.3 },
		{ id: 'char-2', kind: 'rubble', x: 0, z: 4, w: 0.5, d: 0.5, h: 0.3 },
	],
});

/** The burned hedges grew back thicker, and a new one closed the north lane too: both ways now need a smash. */
const overgrown = deriveState(scorched, {
	label: 'The brambles grew back, across both lanes',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	from: ['scorched'],
	deeds: ['visited', 'time', 'died'],
	removeBlocks: ['char-1', 'char-2'],
	addProps: [
		...hedge('m', 0),
		...['w', 'e'].flatMap((tag, k) => hedge(tag, k ? 4 : -4).filter((_, i) => i % 2 === 1)),
		...[-5.5, -4.6, -3.7, -2.8, -2.1].map((z, i) => ({ id: `lane-hedge-${i}`, kind: 'bramble' as const, x: -5, z, ...(i === 2 ? { loot: 2 } : {}) })),
	],
});

export const bramblePath: RoomDef = {
	id: 'bramble-path',
	name: 'room.bramble-path',
	area: 'forest',
	size: { width: 22, depth: 12 },
	map: { x: 1, y: -1 },
	spawn: { x: -8, z: 0 },
	doors: [
		{ id: 'west', side: 'west', offset: 0, to: 'forest-edge', toDoor: 'east' },
		{ id: 'east', side: 'east', offset: 0, to: 'ember-hollow', toDoor: 'west' },
	],
	states: { base, scorched, overgrown },
};

/** Fourteen brambles at 0.9 m along z = -1, splitting the lanes from x -6 to 6. A coin in every fourth. */
function divider(): PropDef[] {
	return Array.from({ length: 14 }, (_, i) => ({ id: `divider-${i}`, kind: 'bramble', x: -5.85 + i * 0.9, z: -1, ...(i % 4 === 2 ? { loot: 1 } : {}) }));
}

/** Seven brambles at 0.9 m from the divider to the south wall, a few carrying a coin. */
function hedge(tag: string, x: number): PropDef[] {
	return [0.3, 1.2, 2.1, 3, 3.9, 4.8, 5.7].map((z, i) => ({ id: `hedge-${tag}-${i}`, kind: 'bramble', x, z, ...(i % 3 === 1 ? { loot: 1 } : {}) }));
}

import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * The first crossfire (W1-07). One perched caster on a reed spit by the north wall, one on an
 * island in the middle; from the west half of the lanes they shoot at right angles, so the heir
 * learns to deflect one bolt while watching the other. The spit and the island are ringed by deep
 * water a dash wide: dash over to silence a caster, or walk the lanes round and take the bolts.
 * A size up from the stub's 20 x 16 by choice: the pair would fit there, but the extra room gives
 * the heir space to move between the bolts.
 */
const base: RoomStateDef = {
	label: 'Reed shallows',
	blocks: [
		// The reed spit by the north wall, ringed by deep water.
		{ id: 'spit-front', kind: 'gap', x: -4.5, z: -5.25, w: 8, d: 1.5 },
		{ id: 'spit-w', kind: 'gap', x: -7.75, z: -7.5, w: 1.5, d: 3 },
		{ id: 'spit-e', kind: 'gap', x: -1.25, z: -7.5, w: 1.5, d: 3 },
		// The pool round the middle island.
		{ id: 'pool-n', kind: 'gap', x: 0, z: -1.75, w: 6, d: 1.5 },
		{ id: 'pool-s', kind: 'gap', x: 0, z: 2.75, w: 6, d: 1.5 },
		{ id: 'pool-w', kind: 'gap', x: -2.25, z: 0.5, w: 1.5, d: 3 },
		{ id: 'pool-e', kind: 'gap', x: 2.25, z: 0.5, w: 1.5, d: 3 },
		// Shallows the lanes wade through.
		{ id: 'shallows-s', kind: 'water', x: 0, z: 6.2, w: 18, d: 3.2 },
		{ id: 'shallows-n', kind: 'water', x: 6, z: -6.5, w: 10, d: 4 },
		{ id: 'shallows-w', kind: 'water', x: -10, z: -3.5, w: 3, d: 4 },
		// Reed clumps, low enough to shoot over.
		{ id: 'reeds-sw', kind: 'rubble', x: -6.5, z: 5, w: 1.2, d: 0.8, h: 0.5 },
		{ id: 'reeds-se', kind: 'rubble', x: 7, z: 3.5, w: 1.2, d: 0.8, h: 0.5 },
		{ id: 'willow-sw', kind: 'tree', x: -10.5, z: 7.5, w: 1.4, d: 1.4 },
		// These two stop the island's bolts short of the pots and the barrel behind them: a place to breathe on the way, from either door (#628).
		{ id: 'willow-s', kind: 'tree', x: -4, z: 5, w: 1.4, d: 1.4 },
		{ id: 'willow-se', kind: 'tree', x: 6.4, z: 4.9, w: 1.4, d: 1.4 },
		{ id: 'willow-ne', kind: 'tree', x: 10.3, z: -7.2, w: 1.6, d: 1.6 },
		{ id: 'willow-n', kind: 'tree', x: 8, z: -6, w: 1.4, d: 1.4 },
	],
	props: [
		{ id: 'reed-chest', kind: 'chest', x: 5.5, z: -7.8, loot: 12 },
		{ id: 'reed-pot-1', kind: 'pot', x: -6, z: 7.3, loot: 2 },
		{ id: 'reed-pot-2', kind: 'pot', x: -7.2, z: 7.6, loot: 2 },
		{ id: 'reed-pot-3', kind: 'pot', x: 4.5, z: 2.5, loot: 2 },
		{ id: 'reed-barrel', kind: 'barrel', x: 9, z: 6.5, loot: 4 },
	],
	// Fire order is spawn order (W1-07): the spit first, then the island.
	spawns: [
		{ id: 'caster-spit', kind: 'caster', x: -4.5, z: -7.5, perch: true },
		{ id: 'caster-island', kind: 'caster', x: 0, z: 0.5, perch: true },
		{ id: 'reed-rusher', kind: 'rusher', x: 5, z: 5.5 },
	],
};

/**
 * The river's turn: high water drowns the north lane between the spit and the island, so the only
 * walk west is the south lane, under both casters at once. The reed clumps go under with it.
 */
const flooded = deriveState(base, {
	label: 'High water has drowned the north lane',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	removeBlocks: ['reeds-sw', 'reeds-se', 'shallows-s'],
	addBlocks: [
		// The drowned lane is meant to block, not to be dashed: with the spit's moat and the island's pool it makes
		// one 3.5 m hole, past a dash. Nothing needs crossing it: the spit is a dash over its west or east moat,
		// the island over the south pool, and the walk west takes the south lane. Two strips only because
		// validateRooms checks each gap block on its own; set-a.test holds the rest reachable with the lane shut.
		{ id: 'drowned-lane-n', kind: 'gap', x: 0, z: -4, w: 6, d: 1 },
		{ id: 'drowned-lane-s', kind: 'gap', x: 0, z: -3, w: 6, d: 1 },
		{ id: 'high-s', kind: 'water', x: 0, z: 6.25, w: 24, d: 5.5 },
	],
});

/**
 * The next turn: the water falls back and leaves silt. The north lane is ground again, and silt
 * has filled the island's west moat and the spit's east one, so both casters can be walked to.
 */
const silted = deriveState(flooded, {
	label: 'Silt has filled the north lane and joined the island to the bank',
	tell: { kind: 'silted', label: 'tell.silted' },
	deeds: ['flood'],
	from: ['flooded'],
	removeBlocks: ['drowned-lane-n', 'drowned-lane-s', 'pool-w', 'spit-e', 'high-s'],
	addBlocks: [
		// The south shallows fall back to where they were in base.
		{ id: 'shallows-s', kind: 'water', x: 0, z: 6.2, w: 18, d: 3.2 },
		// Silt bars the water left on the new ground, low enough to shoot over.
		{ id: 'silt-bar-w', kind: 'rubble', x: -6, z: -3.2, w: 1.6, d: 0.5, h: 0.4 },
		{ id: 'silt-bar-n', kind: 'rubble', x: 0, z: -7.8, w: 1.2, d: 0.5, h: 0.4 },
	],
});

/**
 * Reeds over shallow water, and the first perched casters.
 */
export const reedShallows: RoomDef = {
	id: 'reed-shallows',
	name: 'room.reed-shallows',
	area: 'river',
	size: { width: 24, depth: 18 },
	// At level 1 the extra enemy met the heir at the door together with the room's own rusher, and killed every slow heir (#628).
	dangerDelay: 1,
	map: { x: 0, y: -10 },
	spawn: { x: 7, z: 1 },
	doors: [
		{ id: 'east', side: 'east', offset: 0, to: 'willow-gate', toDoor: 'west' },
		{ id: 'west', side: 'west', offset: 0, to: 'mill-race', toDoor: 'east' },
	],
	states: { base, flooded, silted },
};

export const content: RiverRoomContent = {
	prizes: {
		// Washed up at the east end of the drowned lane.
		flooded: [prize('drift-crate', 5, -3.2)],
		// Turned up in the silt where the lane was.
		silted: [prize('silt-chest', 3.5, -3.4)],
	},
	notes: {
		'note.change.reed-shallows.flooded': 'High water drowned the north lane in the reed shallows. Take the south one, under both casters.',
		'note.change.reed-shallows.silted': 'Silt filled the reed shallows. You can walk out to both casters now.',
	},
	places: [
		{ state: 'flooded', key: 'story.place.reed-shallows.flooded', text: 'The reeds are under water, and the north lane with them. Wade the south way.', changedNow: true },
		{ state: 'flooded', key: 'story.place.reed-shallows.flooded-2', text: 'Deep water still covers the north lane.' },
		{ state: 'silted', key: 'story.place.reed-shallows.silted', text: 'The water has gone down and left soft new ground behind.', changedNow: true },
		{ state: 'silted', key: 'story.place.reed-shallows.silted-2', text: 'Silt joins the island to the bank. Driftwood lies where the water was.' },
	],
};

import { deriveState } from '../derive';
import type { RoomDef, RoomStateDef } from '../types';
import { prize, type RiverRoomContent } from './content';

/**
 * Crossfire over the weir.
 *
 * The spill below the weir and the tailrace cut the south landing off: the way west is a dash
 * over the tailrace. Two perched casters fire across the landing at right angles, in turn: one
 * from the pond above the weir (south) and one from the east islet (west). Gaps ring both
 * perches, so the heir reaches neither on foot. The islet's chest takes a dash under the second
 * caster's nose.
 */
const base: RoomStateDef = {
	label: 'Weir',
	blocks: [
		{ id: 'spill', kind: 'gap', x: 2.625, z: -2, w: 14.75, d: 1.5 },
		// The tailrace runs wall to wall, cutting the pond off from the west bank; both run into the spill, so no seam is left.
		{ id: 'tailrace', kind: 'gap', x: -4, z: 0, w: 1.5, d: 16 },
		{ id: 'islet-channel', kind: 'gap', x: 6, z: 2.625, w: 1.5, d: 10.75 },
		{ id: 'pond', kind: 'water', x: 3.25, z: -5.25, w: 13, d: 5 },
		// Shades the west door from the pond, so an heir on the way back can look before the first bolt. Out of the landing's way.
		{ id: 'willow-bank', kind: 'tree', x: -6.3, z: -1.3, w: 1.4, d: 1.4 },
		{ id: 'weir-post-w', kind: 'pillar', x: -3, z: -3.3, w: 0.5, d: 0.5, h: 1.2 },
		{ id: 'weir-post-e', kind: 'pillar', x: 9.2, z: -3.3, w: 0.5, d: 0.5, h: 1.2 },
	],
	props: [
		{ id: 'sluice-chest', kind: 'chest', x: 8.4, z: 6.3, loot: 12 },
		{ id: 'landing-pot-1', kind: 'pot', x: -2.3, z: 6.6, loot: 2 },
		{ id: 'landing-pot-2', kind: 'pot', x: 3.8, z: 6.8, loot: 2 },
		{ id: 'west-crate', kind: 'crate', x: -8.4, z: 6.4, loot: 3 },
	],
	// Spawn order is fire order: the pond caster opens.
	spawns: [
		{ id: 'pond-caster', kind: 'caster', x: 2, z: -5.5, perch: true },
		{ id: 'islet-caster', kind: 'caster', x: 8.5, z: 2, perch: true },
	],
};

/**
 * High water (the river's turn): the pond overtops the weir and a second spill runs across the
 * landing, from the tailrace to the islet channel. The landing's north half is its own strip now,
 * a dash on under the crossfire, and the pond caster is two dashes away instead of one.
 */
const flooded = deriveState(base, {
	label: 'The pond overtopped the weir and cut the landing in two',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['flood'],
	// High water takes the jammed boards and the cairn with it.
	from: ['base', 'collapsed'],
	// And the west post, which may already be down: the state can't tell which it followed, so it never stands in the flood.
	removeBlocks: ['weir-post-w'],
	// Runs into the tailrace and the islet channel, so no seam is left.
	addBlocks: [
		{ id: 'overspill', kind: 'gap', x: 1, z: 2, w: 10, d: 1.5 },
		{ id: 'overspill-shallows', kind: 'water', x: 1, z: 3.1, w: 8.5, d: 0.7 },
	],
});

/**
 * Collapsed (died, fought): the weir's west post came down, and its boards washed into the
 * tailrace and jammed there, a walk over to the west bank where every crossing was a dash. A
 * cairn stands on the landing. The boards are a plank, so they still break.
 */
const collapsed = deriveState(base, {
	label: 'The weir broke and its boards jammed across the tailrace',
	// Drawn as a collapse, but no floor gave way: the boards make a walk over. Its own caption (#417).
	tell: { kind: 'collapsed-floor', label: 'tell.weir-boards' },
	deeds: ['died', 'fought'],
	// The tailrace stops either side of the boards: a plank is floor in its own rectangle.
	removeBlocks: ['tailrace', 'weir-post-w'],
	addBlocks: [
		{ id: 'tailrace-n', kind: 'gap', x: -4, z: -2.375, w: 1.5, d: 11.25 },
		{ id: 'tailrace-s', kind: 'gap', x: -4, z: 6.375, w: 1.5, d: 3.25 },
		{ id: 'weir-boards', kind: 'plank', x: -4, z: 4, w: 1.5, d: 1.5 },
		{ id: 'cairn', kind: 'rubble', x: -1.5, z: 1, w: 1, d: 1, h: 0.8 },
	],
});

export const weir: RoomDef = {
	id: 'weir',
	name: 'room.weir',
	area: 'river',
	size: { width: 20, depth: 16 },
	map: { x: 3, y: -12 },
	spawn: { x: 0, z: 4 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'fishers-hut', toDoor: 'north' },
		{ id: 'west', side: 'west', offset: 0, to: 'otter-holt', toDoor: 'east' },
	],
	states: { base, flooded, collapsed },
};

export const content: RiverRoomContent = {
	prizes: {
		// Washed over the weir onto the landing's north strip.
		flooded: [prize('weir-wreck', 1, 0)],
		// An offering left at the cairn.
		collapsed: [prize('cairn-offering', -1.5, 2.7)],
	},
	notes: {
		'note.change.weir.flooded': 'The pond spilled over the weir and cut the landing in two. More dashing under the casters.',
		'note.change.weir.collapsed': 'The weir broke, and its boards jammed across the race below. You can walk over to the west bank.',
		'note.change.weir.collapsed.died': 'The weir broke where I fell. Its boards jammed across the race below, so you can walk to the west bank.',
	},
	places: [
		{ state: 'flooded', key: 'story.place.weir.flooded', text: 'The pond spills over the weir. A new channel cuts the landing in two.', changedNow: true },
		{ state: 'flooded', key: 'story.place.weir.flooded-2', text: 'Water still pours over the weir and across the landing.' },
		{ state: 'collapsed', key: 'story.place.weir.collapsed', text: 'The weir has broken. Its boards lie jammed across the race below.', changedNow: true },
		{ state: 'collapsed', key: 'story.place.weir.collapsed-2', text: 'A cairn stands on the landing, by the broken weir.' },
	],
};

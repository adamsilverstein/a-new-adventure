import { deriveState } from '../derive';
import type { BlockDef, RoomDef, RoomStateDef } from '../types';

/** Where the path enters and leaves the ring, degrees. */
const SOUTH = 90;
const NORTH = 270;

/**
 * The forest shrine: one stackable item each generation.
 *
 * A breather after the swarm and a reward: the shrine stands in a fairy ring of mushrooms,
 * open to the south so it's the first thing the heir sees. Two rushers stand back by the
 * north exit, out of aggro range at the shrine, to try the new item on. A bramble gap in
 * the south-east trees hides a chest.
 */
const base: RoomStateDef = {
	label: 'Mushroom ring',
	blocks: [
		...ring(),
		// The south-east nook, closed by one bramble. Low bushes, so the chest peeks over them.
		{ id: 'nook-w', kind: 'tree', x: 5.6, z: 8, w: 1.2, d: 4, h: 1.6 },
		{ id: 'nook-n', kind: 'tree', x: 8.6, z: 5.6, w: 2.8, d: 1.2, h: 1.6 },
		{ id: 'oak-nw', kind: 'tree', x: -8.3, z: -8.3, w: 2, d: 2 },
		{ id: 'oak-ne', kind: 'tree', x: 8.3, z: -8.3, w: 2, d: 2 },
	],
	props: [
		{ id: 'shrine', kind: 'shrine', x: 0, z: -1 },
		{ id: 'nook-bramble', kind: 'bramble', x: 6.7, z: 5.6 },
		{ id: 'nook-chest', kind: 'chest', x: 8, z: 8.2, loot: 12 },
		{ id: 'ring-pot-1', kind: 'pot', x: -5.5, z: 1.5, loot: 2 },
		{ id: 'ring-pot-2', kind: 'pot', x: 5.2, z: 1.8, loot: 2 },
		{ id: 'ring-pot-3', kind: 'pot', x: -4, z: 6, loot: 1 },
		{ id: 'north-crate', kind: 'crate', x: 3, z: -8.5, loot: 3 },
	],
	spawns: [
		{ id: 'ring-rusher-1', kind: 'rusher', x: -6.5, z: -6.2 },
		{ id: 'ring-rusher-2', kind: 'rusher', x: 6.5, z: -6.2 },
	],
};

/** The ring grew tall and close: giant caps leave only the south way in to the shrine. */
const overgrown = deriveState(base, {
	label: 'The mushroom ring grew tall and closed',
	tell: { kind: 'overgrown', label: 'tell.overgrown' },
	deeds: ['visited', 'time'],
	removeBlocks: ring().map((b) => b.id!),
	addBlocks: ring('giant-cap', 1.1, 1.2, [SOUTH]),
});

/** The ring burned: ash where the giant caps stood, and the nook's bramble gone. */
const scorched = deriveState(overgrown, {
	label: 'The ring burned to ash',
	tell: { kind: 'scorched', label: 'tell.scorched' },
	from: ['overgrown'],
	deeds: ['fought', 'died'],
	removeBlocks: ring('giant-cap', 1.1, 1.2, [SOUTH]).map((b) => b.id!),
	removeProps: ['nook-bramble'],
	addBlocks: ring('ash-cap', 0.5, 0.15),
	addProps: [{ id: 'ash-pot', kind: 'pot', x: -2.5, z: 4.5, loot: 3 }],
});

export const mushroomRing: RoomDef = {
	id: 'mushroom-ring',
	name: 'room.mushroom-ring',
	area: 'forest',
	size: { width: 20, depth: 20 },
	map: { x: 2, y: -5 },
	spawn: { x: 0, z: 7 },
	doors: [
		{ id: 'south', side: 'south', offset: 0, to: 'swarm-hive', toDoor: 'north' },
		{ id: 'north', side: 'north', offset: 0, to: 'thorn-maze', toDoor: 'south-east' },
	],
	states: { base, overgrown, scorched },
};

/**
 * Mushroom caps round the shrine, every 30 degrees but on the path, which runs through from
 * south to north. The base caps are low enough to see over and far enough apart to walk
 * between; giant ones close the gaps, the north one too.
 */
function ring(tag = 'cap', size = 0.7, h = 0.5, open = [SOUTH, NORTH]): BlockDef[] {
	const caps: BlockDef[] = [];
	for (let deg = 0; deg < 360; deg += 30) {
		if (open.includes(deg)) continue;
		const a = (deg * Math.PI) / 180;
		caps.push({ id: `${tag}-${deg}`, kind: 'rubble', x: Math.round(Math.cos(a) * 3.5 * 100) / 100, z: Math.round((-1 + Math.sin(a) * 3.5) * 100) / 100, w: size, d: size, h });
	}
	return caps;
}

import { banks, outcrop, planks, sealStone, shrine, stashChest, standingStone } from './forest';
import { ground, pit, scatter } from './ground';
import { bramble, grove, rock, rockPile, rottenLog, stump, tree, treeLine } from './nature';
import { bank, banner, barrel, chest, column, crate, door, fence, house, plank, platform, pot, stoneWall, well } from './village';

/**
 * The environment kit (#60): procedural village and forest pieces in the warm
 * storybook look. Each piece returns a `Group` (or a small record with the
 * parts that move) whose static parts are merged into one vertex-coloured
 * mesh, so a piece costs one draw call. Pieces are visual only: colliders,
 * health and interactables stay with world/.
 *
 * Origin at the piece's footprint centre on the floor, +y up, +z towards the
 * camera. Every piece takes a `seed`, so a room looks the same every visit.
 */
export const kit = {
	// Ground.
	ground,
	scatter,
	pit,
	// Village.
	house,
	stoneWall,
	column,
	platform,
	fence,
	pot,
	crate,
	barrel,
	chest,
	bank,
	well,
	door,
	plank,
	banner,
	// Nature, both areas.
	tree,
	grove,
	treeLine,
	bramble,
	rock,
	rockPile,
	stump,
	rottenLog,
	// Forest set pieces.
	standingStone,
	outcrop,
	planks,
	banks,
	shrine,
	stashChest,
	sealStone,
};

export type { Area, Footprint } from './nature';
export type { Rect } from './ground';
export type { ChestPiece, DoorPiece } from './village';
export type { GlowPiece } from './forest';
export { lumpy, Parts, patches } from './parts';

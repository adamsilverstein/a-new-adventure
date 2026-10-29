import { banks, outcrop, planks, sealStone, shrine, stashChest, standingStone } from './forest';
import { ground, pit, scatter } from './ground';
import { bramble, campfire, grove, log, rock, rockPile, rottenLog, stones, stump, thicket, tree, treeLine, woodpile } from './nature';
import { bank, banner, barrel, chest, column, crate, door, fence, house, plank, platform, pot, shelf, slab, stall, stoneWall, tent, trough, well } from './village';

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
	tent,
	stall,
	slab,
	shelf,
	trough,
	// Nature, both areas.
	tree,
	grove,
	treeLine,
	bramble,
	rock,
	rockPile,
	stump,
	rottenLog,
	thicket,
	log,
	campfire,
	woodpile,
	stones,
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
export type { FloorStyle, Rect } from './ground';
export type { ChestPiece, DoorPiece } from './village';
export type { GlowPiece } from './forest';
export { lumpy, Parts, patches } from './parts';

import type { Group } from 'three';
import { banner, boots, column, crackedWall, door, fence, forestGate, house, neighbour, plank, platform, sealSlab, signArm, signpost, slab, stall, stoneWall, tent, wallRemains, well, yardWall } from './buildings';
export type { HouseLights, Mended } from './buildings';
import { lanternPost } from './lantern';
import { cached } from './cache';
import { burntTent } from './burnt';
import { fallenCrown, rootBall } from './fallen';
import { toadstool } from './fungi';
import { doorstepFlowers, ground, pit, scatter } from './ground';
import { campfire, log, planks, rottenLog, stump, woodpile } from './logs';
import { type GlowPiece, sealStone, shrine } from './monuments';
import { bramble, grove, thicket, tree, treeLine, woods } from './nature';
import { bank, coinSign, barrel, billets, chest, crate, flagpole, mallet, pot, shelf, stashChest, stashLid, trough } from './props';
import { cinders, torch } from './thresholds';
import { banks, outcrop, rock, rockPile, standingStone, stones } from './rocks';
import { bankStones, brokenFlags, debris, earthBank, fallenStone, marker, menhir, parapetStub, ruinWall, spoil } from './ruins';

/** Caches a piece with a glowing part: each call gets its own clones, so one can pulse without the rest. */
function cachedGlow(name: string, build: (o?: { seed?: number }) => GlowPiece): (o?: { seed?: number }) => GlowPiece {
	const group = cached(name, (o?: { seed?: number }) => build(o).group);
	return (o = {}) => {
		const g = group(o);
		return { group: g, glow: g.getObjectByName('glow') as Group };
	};
}

/**
 * The environment kit (#60): procedural village and forest pieces in the warm
 * storybook look. Each piece returns a `Group` (or a small record with the
 * parts that move) whose static parts are merged into one vertex-coloured
 * mesh, so a piece costs one draw call. Pieces are visual only: colliders,
 * health and interactables stay with world/.
 *
 * Pieces are cached by their arguments (see cache.ts): a repeat call clones the
 * first build and shares its geometry, so never dispose a kit geometry whose
 * `userData.shared` is set. `chest` and `door` return records of
 * moving parts and are built fresh each time.
 *
 * Origin at the piece's footprint centre on the floor, +y up, +z towards the
 * camera. Every piece takes a `seed`, so a room looks the same every visit.
 */
export const kit = {
	// Ground.
	ground: cached('ground', ground),
	scatter: cached('scatter', scatter),
	doorstepFlowers: cached('doorstepFlowers', doorstepFlowers),
	pit: cached('pit', pit),
	// Village.
	house: cached('house', house),
	boots: cached('boots', boots),
	stoneWall: cached('stoneWall', stoneWall),
	yardWall: cached('yardWall', yardWall),
	neighbour: cached('neighbour', neighbour),
	column: cached('column', column),
	platform: cached('platform', platform),
	fence: cached('fence', fence),
	pot: cached('pot', pot),
	crate: cached('crate', crate),
	barrel: cached('barrel', barrel),
	chest,
	bank: cached('bank', bank),
	coinSign: cached('coinSign', coinSign),
	well: cached('well', well),
	door,
	plank: cached('plank', plank),
	banner: cached('banner', banner),
	tent: cached('tent', tent),
	stall: cached('stall', stall),
	slab: cached('slab', slab),
	shelf: cached('shelf', shelf),
	trough: cached('trough', trough),
	signpost: cached('signpost', signpost),
	signArm: cached('signArm', signArm),
	forestGate: cached('forestGate', forestGate),
	crackedWall: cached('crackedWall', crackedWall),
	wallRemains: cached('wallRemains', wallRemains),
	sealSlab: cached('sealSlab', sealSlab),
	flagpole: cached('flagpole', flagpole),
	billets: cached('billets', billets),
	mallet: cached('mallet', mallet),
	torch: cached('torch', torch),
	lanternPost: cached('lanternPost', lanternPost),
	cinders: cached('cinders', cinders),
	// Nature, both areas.
	tree: cached('tree', tree),
	grove: cached('grove', grove),
	treeLine: cached('treeLine', treeLine),
	woods: cached('woods', woods),
	bramble: cached('bramble', bramble),
	rock: cached('rock', rock),
	rockPile: cached('rockPile', rockPile),
	stump: cached('stump', stump),
	rottenLog: cached('rottenLog', rottenLog),
	thicket: cached('thicket', thicket),
	log: cached('log', log),
	rootBall: cached('rootBall', rootBall),
	fallenCrown: cached('fallenCrown', fallenCrown),
	toadstool: cached('toadstool', toadstool),
	burntTent: cached('burntTent', burntTent),
	campfire: cached('campfire', campfire),
	woodpile: cached('woodpile', woodpile),
	stones: cached('stones', stones),
	// Forest set pieces.
	standingStone: cached('standingStone', standingStone),
	outcrop: cached('outcrop', outcrop),
	ruinWall: cached('ruinWall', ruinWall),
	debris: cached('debris', debris),
	spoil: cached('spoil', spoil),
	fallenStone: cached('fallenStone', fallenStone),
	marker: cached('marker', marker),
	bankStones: cached('bankStones', bankStones),
	earthBank: cached('earthBank', earthBank),
	parapetStub: cached('parapetStub', parapetStub),
	brokenFlags: cached('brokenFlags', brokenFlags),
	menhir: cached('menhir', menhir),
	planks: cached('planks', planks),
	banks: cached('banks', banks),
	shrine: cachedGlow('shrine', shrine),
	stashChest: cached('stashChest', stashChest),
	stashLid: cached('stashLid', stashLid),
	sealStone: cachedGlow('sealStone', sealStone),
};

export type { Area, Footprint, Habitat, Side } from './nature';
export type { Landmark } from './landmarks';
export { type Region, type Species, speciesNamed } from './trees';
export type { FloorStyle, Rect } from './ground';
export type { DoorPiece, Neighbour } from './buildings';
export type { ChestPiece } from './props';
export { wellWater } from './buildings';
export { crackShape, runeShape } from './marks';
export { pathStone, scorchMark, siltBanks, torchFlame, vines } from './thresholds';
export type { GlowPiece } from './monuments';
export { lanternAt, lanternGlass } from './lantern';
export { lumpy, Parts, patches } from './parts';
export { cachedPieces, isShared } from './cache';

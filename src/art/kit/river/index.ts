import { cached } from '../cache';
import { boat } from './boat';
import { bridge, deckPlank } from './bridge';
import { reedCaster } from './caster';
import { castleCard } from './castle';
import { portcullis } from './gate';
import { cairn, lyingClub, tollPost } from './markers';
import { mill } from './mill';
import { pathLantern } from './path-lantern';
import { reeds, willow, willows } from './plants';
import { boulder, troll } from './troll';
import { fordSurface, sandbar, water } from './water';

/**
 * The river kit (M3a, #266): water, reeds, willows, the mill, the troll's
 * bridge in its three conditions, the troll and the reed-caster. Same rules
 * as the forest kit (one merged mesh per static piece, cached by arguments,
 * visual only, a `seed` on everything, origin on the floor, +z to camera).
 *
 * Not re-exported from `@art/index` or `kit/index`: the river loads after
 * the title card, so world/ pulls it in with a dynamic import when the family
 * first heads north:
 *
 *   const { riverKit } = await import('@art/kit/river/index');
 *
 * `water`, `mill`, `troll` and `reedCaster` return records with moving parts
 * and are built fresh each call.
 */
export const riverKit = {
	water,
	sandbar: cached('river:sandbar', sandbar),
	reeds: cached('river:reeds', reeds),
	willow: cached('river:willow', willow),
	willows: cached('river:willows', willows),
	mill,
	bridge: cached('river:bridge', bridge),
	deckPlank: cached('river:deckPlank', deckPlank),
	tollPost: cached('river:tollPost', tollPost),
	cairn: cached('river:cairn', cairn),
	trollClub: cached('river:trollClub', lyingClub),
	boat: cached('river:boat', boat),
	portcullis: cached('river:portcullis', portcullis),
	castleCard,
	pathLantern,
	troll,
	boulder: cached('river:boulder', boulder),
	reedCaster,
	fordSurface,
};

export { WATER_LEVEL, type WaterBank, type WaterOptions, type WaterPiece } from './water';
export { BRIDGE_WATER_DEPTH, pierRects, type BridgeCondition, type BridgeOptions } from './bridge';
export { TROLL_POSES, type TrollPiece, type TrollPose } from './troll';
export type { CasterPiece } from './caster';
export type { MillPiece } from './mill';
export type { PlantFootprint } from './plants';
export { RIVER } from './common';

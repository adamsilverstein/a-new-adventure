import { vertexColourMaterial } from '@art/materials';
import { PALETTE, paletteColour } from '@art/palette';
import { withThorns } from '@art/thorns';
import { streamMaterial } from '@art/kit/living/stream';
import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { applyExitPalette, createExitMaterials } from './exit-markers';
import { FOE_COLOUR } from './goal-pin';

/** A stream's deep channel, by palette: much darker than the shallows, so nobody steps in, and still water rather than a black strip. */
const CHANNEL = { normal: 0x12485a, safe: 0x101014 } as const;
/** Its edges and ripples: well under the shallows beside it, so nobody takes it for more to wade. */
const CHANNEL_RIM = { normal: 0x2f7080, safe: 0x34343c } as const;
/** Pool water's paler edge, by palette. */
const POOL_RIM = { normal: 0x8fd0d8, safe: 0x9a9aa2 };

/**
 * Room materials in the warm storybook palette from @art/palette (#51) until
 * the environment kit replaces them. Values are spaced so props, walls and
 * tells read in greyscale too; `applyPalette` swaps the few hue-carrying ones for
 * settings.colourSafe.
 */
export function createMaterials() {
	const m = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
		new MeshStandardMaterial({ color, roughness: 0.9, ...extra });
	const water = m(PALETTE.water, { transparent: true, opacity: 0.75, roughness: 0.2 });
	const poolRim = new Color(POOL_RIM.normal);
	const channel = new Color(CHANNEL.normal);
	const channelRim = new Color(CHANNEL_RIM.normal);
	return {
		floor: m(PALETTE.grass),
		street: m(PALETTE.path),
		wall: m(PALETTE.plaster),
		trim: m(PALETTE.timber),
		roof: m(PALETTE.roof),
		pit: m(0x0b0a0d, { roughness: 1 }),
		pot: m(PALETTE.clay),
		crate: m(0x9c7a4c),
		barrel: m(PALETTE.timber),
		band: m(PALETTE.iron, { metalness: 0.4, roughness: 0.5 }),
		crack: m(0x1a1714),
		crackedWall: m(PALETTE.stone),
		rubble: m(PALETTE.stoneDark),
		chest: m(0xb88a3a),
		chestTrim: m(PALETTE.gold, { metalness: 0.6, roughness: 0.4 }),
		inherited: m(0x6b4a8a),
		banner: m(0xe8e0d0, { side: DoubleSide }),
		bank: m(0x5a5a62, { metalness: 0.5, roughness: 0.5 }),
		door: m(PALETTE.timberDark),
		doorFrame: m(PALETTE.timberDark),
		barricade: m(PALETTE.timber),
		/** Still water in the well. */
		water,
		/** Pools and streams lying on the floor. Shares `water`'s colour, so a palette swap moves both. */
		pool: streamMaterial({ deep: water.color, rim: poolRim, clear: true }),
		poolRim,
		/** Outdoor streams, sunk in the floor: the part to wade, and the deep channel. */
		brook: streamMaterial({ deep: water.color, rim: poolRim }),
		channel: streamMaterial({ deep: channel, rim: channelRim }),
		channelDeep: channel,
		channelRim,
		ripple: m(0xbfe3ff, { transparent: true, opacity: 0.8, roughness: 0.2 }),
		scorch: m(0x16120f, { transparent: true, opacity: 0.85 }),
		// Vines are drawn in greys, so the colour-safe setting can still pick their colour.
		vine: m(PALETTE.leafDark, { vertexColors: true, flatShading: true }),
		leaf: m(PALETTE.leaf, { flatShading: true }),
		bark: m(PALETTE.bark),
		// Greybox forest colours, unused since the environment kit (#60); kept so open branches merge.
		tree: m(0x4c5a3c),
		bramble: m(0x5b3f48),
		rottenLog: m(0x8a7357),
		shrine: m(0xa8a294, { emissive: 0x2a2818 }),
		// Kit brambles draw with this, so the colour-safe setting can darken them all live.
		brambleKit: withThorns(vertexColourMaterial().clone()),
		// Brambles left standing in a scorched room: still green so they read as breakable, but singed.
		brambleSinged: withThorns(vertexColourMaterial().clone(), 0.3),
		/** A door held by a seal: a dressed stone slab with the seal's rune ring, not a barricade of planks. */
		sealSlab: m(PALETTE.stoneDark, { flatShading: true }),
		sealRune: m(0x9fe8d0, { emissive: 0x3fb89a, emissiveIntensity: 0.9 }),
		/** A waystone's carved rune: dull until the pair is lit (cloned per stone, since lighting animates it). */
		waystoneRune: m(0x4a5560, { emissive: 0x8fd8ff, emissiveIntensity: 0 }),
		/** Silt left on a threshold when the river fell back (the `silted` tell): pale sand, apart from grass by value. */
		silt: m(0xd8c89a, { flatShading: true }),
		/** Weak planks: a dark split across each, so a deck that can give way reads before it does. */
		plankSplit: m(0x14100c),
		tellIcon: m(0xf2efe6, { emissive: 0x3a382f }),
		/** The goal's star (#571): the map star's colour with a dark rim, over walls and trees like the other pins. */
		goalStar: new MeshBasicMaterial({ color: 0x8fe3ff, depthTest: false, transparent: true }),
		/** A guardian out of the picture (#651): the outline every enemy wears while it fights (guardian/troll-body.ts, `OUTLINE`). */
		foePin: new MeshBasicMaterial({ color: FOE_COLOUR.calm, depthTest: false, transparent: true }),
		goalRim: new MeshBasicMaterial({ color: 0x15202a, depthTest: false, transparent: true }),
		/** The family's chest left shut (#726): its red and its brass. */
		chestPin: new MeshBasicMaterial({ color: 0xc8372d, depthTest: false, transparent: true }),
		chestPinBrass: new MeshBasicMaterial({ color: 0xffd257, depthTest: false, transparent: true }),
		/** Door tell icons draw over trees and walls, like their captions, so a tree beside a door never hides one. */
		tellIconOverlay: m(0xf2efe6, { emissive: 0x3a382f, depthTest: false }),
		...createExitMaterials(),
	};
}

export type WorldMaterials = ReturnType<typeof createMaterials>;

/** Colour-safe swaps: water and its ripples move to value contrast instead of blue. */
export function applyPalette(mats: WorldMaterials, colourSafe: boolean): void {
	mats.water.color.setHex(paletteColour('water', colourSafe));
	mats.channelDeep.setHex(colourSafe ? CHANNEL.safe : CHANNEL.normal);
	mats.channelRim.setHex(colourSafe ? CHANNEL_RIM.safe : CHANNEL_RIM.normal);
	mats.poolRim.setHex(colourSafe ? POOL_RIM.safe : POOL_RIM.normal);
	mats.ripple.color.setHex(colourSafe ? 0xffffff : 0xbfe3ff);
	mats.vine.color.setHex(paletteColour('leafDark', colourSafe));
	// Brambles move from green to near-black, so they part from the grass by value, not hue.
	mats.brambleKit.color.setHex(colourSafe ? 0x3a3a3a : 0xffffff);
	mats.brambleSinged.color.setHex(colourSafe ? 0x3a3a3a : 0x9a8a6a);
	applyExitPalette(mats, colourSafe);
}

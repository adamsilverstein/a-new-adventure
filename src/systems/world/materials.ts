import { DoubleSide, MeshStandardMaterial } from 'three';

/**
 * Greybox palette. Values are spaced so props, walls and tells read in
 * greyscale too; `applyPalette` swaps the few hue-carrying ones for
 * settings.colourSafe.
 */
export function createMaterials() {
	const m = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
		new MeshStandardMaterial({ color, roughness: 0.9, ...extra });
	return {
		floor: m(0x8a8070),
		street: m(0x9a917f),
		wall: m(0x6a6378),
		trim: m(0x4a4452),
		roof: m(0x7a3b33),
		pit: m(0x0b0a0d, { roughness: 1 }),
		pot: m(0xc0794a),
		crate: m(0x9c7a4c),
		barrel: m(0x7d5a3a),
		band: m(0x3a3a3a, { metalness: 0.4, roughness: 0.5 }),
		crack: m(0x1a1714),
		crackedWall: m(0x9a92a3),
		rubble: m(0x77706a),
		chest: m(0xb88a3a),
		chestTrim: m(0xe8c867, { metalness: 0.6, roughness: 0.4 }),
		inherited: m(0x6b4a8a),
		banner: m(0xe8e0d0, { side: DoubleSide }),
		bank: m(0x5a5a62, { metalness: 0.5, roughness: 0.5 }),
		door: m(0x3b2f2a),
		doorFrame: m(0x2a2220),
		barricade: m(0x6e5032),
		water: m(0x3d7fb8, { transparent: true, opacity: 0.75, roughness: 0.2 }),
		ripple: m(0xbfe3ff, { transparent: true, opacity: 0.8, roughness: 0.2 }),
		scorch: m(0x16120f, { transparent: true, opacity: 0.85 }),
		vine: m(0x3f7a3a),
		// Forest greybox until the environment kit (#60) replaces it.
		tree: m(0x4c5a3c),
		bramble: m(0x5b3f48),
		rottenLog: m(0x8a7357),
		shrine: m(0xa8a294, { emissive: 0x2a2818 }),
		tellIcon: m(0xf2efe6, { emissive: 0x3a382f }),
		/** Door tell icons draw over trees and walls, like their captions, so a tree beside a door never hides one. */
		tellIconOverlay: m(0xf2efe6, { emissive: 0x3a382f, depthTest: false }),
	};
}

export type WorldMaterials = ReturnType<typeof createMaterials>;

/** Colour-safe swaps: water and its ripples move to value contrast instead of blue. */
export function applyPalette(mats: WorldMaterials, colourSafe: boolean): void {
	mats.water.color.setHex(colourSafe ? 0x2b2b30 : 0x3d7fb8);
	mats.ripple.color.setHex(colourSafe ? 0xffffff : 0xbfe3ff);
	mats.vine.color.setHex(colourSafe ? 0x1f1f1f : 0x3f7a3a);
}

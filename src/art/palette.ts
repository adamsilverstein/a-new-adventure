/**
 * The warm storybook palette (Q2 in 14-m2-brief.md): saturated greens and
 * terracotta under a warm low sun, with cool shade so the warm reads. Hex
 * numbers, so three's `Color.setHex` and `MeshStandardMaterial({ color })`
 * take them directly. Change the look here, not in systems.
 */
export const PALETTE = {
	// Ground and village.
	grass: 0x5e9e46,
	grassDeep: 0x3f7a34,
	meadow: 0x8cbc52,
	path: 0xc9a46c,
	pathDark: 0xa98250,
	cobble: 0xb59a7a,
	plaster: 0xeee0c4,
	plasterShade: 0xc7ad86,
	stone: 0x9a8f86,
	stoneDark: 0x6e655f,
	timber: 0x7a4a2a,
	timberDark: 0x4e2f1c,
	terracotta: 0xc0583a,
	roof: 0xa8452f,
	clay: 0xd27a4a,
	straw: 0xd9b45a,
	iron: 0x4a4648,
	gold: 0xe0b040,
	cloth: 0xf0e4c8,
	pit: 0x120d0c,

	// Forest.
	leaf: 0x4f8f34,
	leafLight: 0x8cc04a,
	leafDark: 0x2f5e2a,
	moss: 0x6a9a3a,
	bark: 0x6a4630,
	barkDark: 0x45301f,
	bramble: 0x5a6a2a,
	thorn: 0x8a5a3a,
	mushroom: 0xd85a48,
	water: 0x3f9ac0,
	waterFoam: 0xd8f0f0,
	ember: 0xff8a3a,
	scorch: 0x1e1612,

	// Light and sky.
	sun: 0xffc98a,
	sky: 0xbcd4e8,
	bounce: 0x8a5a3e,
	rim: 0xffcf8a,
	dusk: 0x3a2a3a,
	forestSky: 0xa8c8a0,
	forestBounce: 0x3e4a26,
	forestDusk: 0x1e2a22,

	// The family (constant on every heir: cape, sash, brooch, sword).
	family: 0xa82a2a,
	familyGold: 0xd8a838,
} as const;

export type PaletteKey = keyof typeof PALETTE;

/**
 * Colour-safe alternates for colours that carry information (water vs floor,
 * vines vs ground, ember vs scorch). Swapped in when the colour-safe setting
 * is on; every other colour stays, so the warm look survives the setting.
 */
export const PALETTE_SAFE: Partial<Record<PaletteKey, number>> = {
	water: 0x2b2b30,
	waterFoam: 0xffffff,
	bramble: 0x1f1f1f,
	leafDark: 0x1f1f1f,
	ember: 0xffffff,
	mushroom: 0xf0f0f0,
};

/** The palette colour to use under the colour-safe setting. */
export function paletteColour(key: PaletteKey, colourSafe = false): number {
	return (colourSafe ? PALETTE_SAFE[key] : undefined) ?? PALETTE[key];
}

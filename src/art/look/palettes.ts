/**
 * Hand-built palettes in the spirit of the Amiga's OCS/ECS chipset: every
 * colour is 12-bit (4 bits a channel, so each channel is a multiple of 0x11),
 * at most 32 at a time in low-res play, 64 for the extra-half-brite pictures
 * Defender of the Crown painted its castles in. Curated by hand for this game's
 * warm storybook scenes, nothing sampled from any shipped game.
 */

/** Snap a 24-bit colour to the nearest 12-bit Amiga colour. */
export function ocs(hex: number): number {
	const ch = (v: number) => Math.round(v / 17) * 17;
	return (ch((hex >> 16) & 255) << 16) | (ch((hex >> 8) & 255) << 8) | ch(hex & 255);
}

const snap = (list: number[]): number[] => [...new Set(list.map(ocs))];

/** 32 colours for play: ramps for grass, foliage, earth, stone, skin, the family crimson and gold, sky and night. */
export const AMIGA_32 = snap([
	// Darks and outline.
	0x110d11, 0x332222, 0x223322,
	// Greens: grass and leaves, dark to sunlit.
	0x224411, 0x336622, 0x558833, 0x77aa44, 0xaacc66,
	// Earth and timber.
	0x553322, 0x775533, 0x997744, 0xccaa77,
	// Stone and plaster.
	0x665566, 0x998888, 0xccbbaa, 0xeeeedd,
	// Skin.
	0xbb7755, 0xeeaa88,
	// Family crimson and gold.
	0x771111, 0xbb2222, 0xdd4433, 0xddaa33, 0xffdd77,
	// Terracotta and clay.
	0xaa4422, 0xdd7744,
	// Water and sky.
	0x224466, 0x3377aa, 0x77bbdd,
	// Tunic blue and purple (adult heir, the inherited chest).
	0x334488, 0x553377,
	// Ghost and highlights.
	0xaaccee, 0xffffff,
]);

/** 64 colours: the 32 plus in-between steps, so gradients band less. */
export const AMIGA_64 = snap([
	...AMIGA_32,
	0x221a1a, 0x444433, 0x2a5519, 0x447728, 0x669938, 0x88bb55, 0xbbdd88,
	0x442211, 0x664422, 0x886644, 0xaa8855, 0xddbb88,
	0x554455, 0x776677, 0xaa9999, 0xddccbb,
	0x995544, 0xcc8866, 0xffccaa,
	0x991818, 0xcc3333, 0xee6644, 0xbb8822, 0xeecc55,
	0xbb5533, 0xee9966,
	0x113355, 0x2a5588, 0x5599cc, 0xaaddee,
	0x445599, 0x664488,
]);

/**
 * The painted palette for cinematic moments (the chest close-up, the
 * generation card): Defender of the Crown's portrait and castle screens lean
 * on warm gold, deep reds and long skin and sky ramps. 64 colours.
 */
export const PAINTED_64 = snap([
	// Night to dusk sky.
	0x110d1a, 0x221a33, 0x332844, 0x443355, 0x664466, 0x885566, 0xaa6655, 0xcc7744, 0xee9944, 0xffbb55, 0xffdd88, 0xffeebb,
	// Shadow and outline.
	0x0d0a08, 0x221510, 0x33221a,
	// Greens, warm.
	0x1a2a11, 0x2a4419, 0x3a5a22, 0x557733, 0x779944, 0x99bb55, 0xbbcc77,
	// Earth, timber, leather.
	0x442a1a, 0x664022, 0x885533, 0xaa7744, 0xcc9966, 0xeebb88,
	// Stone, warm-lit.
	0x554444, 0x776655, 0x998877, 0xbbaa99, 0xddccbb, 0xffeedd,
	// Skin, a long ramp for faces.
	0x663322, 0x884433, 0xaa5544, 0xcc7755, 0xdd9977, 0xeebb99, 0xffddbb,
	// Crimson and gold, the family.
	0x550a0a, 0x771111, 0x992211, 0xbb2222, 0xdd3322, 0x996611, 0xbb8822, 0xddaa33, 0xffcc55, 0xffee99,
	// Hair, white and grey.
	0xccbbaa, 0xeeeeee,
	// Cool accents: blue tunic, the ghost, water.
	0x223366, 0x334488, 0x5566aa, 0x7799cc, 0xaaccee, 0x335566, 0x5588aa,
	// Purple for the chest and dusk.
	0x442244, 0x663355,
]);

export type LookPalette = 'amiga32' | 'amiga64' | 'painted64';

export const PALETTES: Record<LookPalette, number[]> = {
	amiga32: AMIGA_32,
	amiga64: AMIGA_64,
	painted64: PAINTED_64,
};

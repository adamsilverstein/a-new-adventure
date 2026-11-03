/**
 * Hand-built palettes in the spirit of the Amiga's OCS/ECS chipset: every
 * colour is 12-bit (4 bits a channel, so each channel is a multiple of 0x11),
 * and at most 64, as in the extra-half-brite pictures Defender of the Crown
 * painted its castles in. Curated by hand for this game's
 * warm storybook scenes, nothing sampled from any shipped game.
 */

/** Snap a 24-bit colour to the nearest 12-bit Amiga colour. */
export function ocs(hex: number): number {
	const ch = (v: number) => Math.round(v / 17) * 17;
	return (ch((hex >> 16) & 255) << 16) | (ch((hex >> 8) & 255) << 8) | ch(hex & 255);
}

const snap = (list: number[]): number[] => [...new Set(list.map(ocs))];

/**
 * The painted palette for the set pieces (the chest close-up, the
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

/** Dusk-sky purples the card's sky needs and a chest close-up never shows. */
export const CHEST_DROPS = [0x443355, 0x664466];

/**
 * The chest close-up's palette: the painted palette without its two dusk
 * purples, plus an ochre for the translucent ancestor's body and a family red
 * for its sash, so F1's family colours (D42) survive the quantize, and two
 * dark wood browns so a timber door reads as wood rather than crimson.
 */
export const CHEST_64 = snap([...PAINTED_64.filter((c) => !CHEST_DROPS.includes(c)), 0x997744, 0xaa4433, 0x442200, 0x663311]);

export type LookPalette = 'painted64' | 'chest64';

export const PALETTES: Record<LookPalette, number[]> = {
	painted64: PAINTED_64,
	chest64: CHEST_64,
};

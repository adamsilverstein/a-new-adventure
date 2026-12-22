import { Group } from 'three';
import { charred, Parts } from '../parts';

/**
 * River colours. Kept here rather than in PALETTE so the river kit stays in
 * its own lazily loaded chunk; promote a colour to PALETTE when a system needs it.
 */
export const RIVER = {
	/** Open water: dark, so a gap over it reads as a drop by value, not hue. */
	deep: 0x13303c,
	shallow: 0x2e6674,
	ford: 0x4f8a8c,
	streak: 0x6fa6ae,
	foam: 0xd8f0f0,
	silt: 0xc8b88a,
	siltDark: 0x9a8a62,
	mud: 0x3a2c22,
	reed: 0x6a8a34,
	reedTop: 0xc0c870,
	cattail: 0x5a3820,
	willow: 0x4f7f30,
	willowLight: 0x9ab850,
	willowBark: 0x5a4a3a,
	/** Weathered deck boards: kept light so the deck stands well clear of the water. */
	deck: 0x9a7a58,
	deckTop: 0xc4a47a,
	/** New boards in a mended bridge, paler still. */
	newDeck: 0xd8b888,
	weak: 0x7a5a3a,
	/** Split-oak shingles on the mill, weathered silver-brown. */
	shingle: 0xb89468,
	shingleDark: 0x6a4c34,
	troll: 0x6e7e5c,
	trollLight: 0x9aa47a,
	trollBelly: 0xa8a080,
	trollDark: 0x3e4a34,
	burlap: 0x9a7a4a,
	rope: 0xc8b07a,
} as const;

/** A Parts that draws charred when `burnt`. */
export function parts(seed: number, burnt = false): Parts {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	return p;
}

/** Merge `p` into one mesh inside a named group. */
export function wrap(name: string, p: Parts): Group {
	const g = new Group();
	g.name = name;
	g.add(p.build(`${name}:mesh`));
	return g;
}

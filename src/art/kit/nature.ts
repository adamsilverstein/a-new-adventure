import { ConeGeometry, Group, type Material, PlaneGeometry } from 'three';
import { addBareTree, addBriar, addBurntBrush, addClump } from './foliage';
import { addLandmark, type Landmark, LANDMARK_SPAN } from './landmarks';
import { charred, Parts, shape } from './parts';
import { addShrub, addSpecies, type Region, shrubFor, type Species, speciesFor } from './trees';

/** Footprint of a block-sized piece: width along x, depth along z, height. */
export interface Footprint {
	w: number;
	d: number;
	h: number;
	seed?: number;
	/** Burnt by fire (a scorched room state): charcoal and ash, trees bare. */
	burnt?: boolean;
}

/** Where a plant grows, which picks its kind and how overgrown it is. */
export interface Habitat {
	region?: Region;
	/** 0 at the village to 1 at the far end of the kingdom. */
	wild?: number;
}

export type Area = 'village' | 'forest';

const wrap = (name: string, parts: Parts, extra?: (g: Group) => void): Group => {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	extra?.(g);
	return g;
};

/** A Parts that draws charred when `burnt`. */
const parts = (seed: number, burnt = false): Parts => {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	return p;
};

/** A single tree. `height` is the top of the crown. */
export function tree({ height = 4, crown = 1.4, pine = false, species, wild = 0, seed = 1 }: { height?: number; crown?: number; pine?: boolean; species?: Species; wild?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	addSpecies(p, species ?? (pine ? 'fir' : 'round'), 0, 0, height, crown, { wild });
	return wrap('kit:tree', p);
}

/**
 * Trees filling a block footprint (a `tree` block): one tree for a small
 * block, a row or a small grove for a long or wide one. Crowns reach past the
 * footprint a little, the trunks stay inside the collider. `species` names the
 * kind; without it each tree picks one that grows there.
 */
export function grove({ w, d, h, seed = 1, burnt = false, region = 'forest', wild = 0, species }: Footprint & Habitat & { species?: Species }): Group {
	const p = parts(seed, burnt);
	const spacing = 2.2;
	const nx = Math.max(1, Math.round(w / spacing));
	const nz = Math.max(1, Math.round(d / spacing));
	const cell = Math.min(w / nx, d / nz);
	const crown = Math.min(1.9, Math.max(0.7, cell * 0.62));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const jx = (p.rng.next() - 0.5) * (w / nx) * 0.3;
			const jz = (p.rng.next() - 0.5) * (d / nz) * 0.3;
			const x = -w / 2 + (i + 0.5) * (w / nx) + jx;
			const z = -d / 2 + (j + 0.5) * (d / nz) + jz;
			const kind = species ?? speciesFor(region, wild, p.rng.next());
			const height = h * (1.05 + p.rng.next() * 0.4);
			const reach = crown * (0.85 + p.rng.next() * 0.3);
			if (burnt) addBareTree(p, x, z, height, reach);
			else addSpecies(p, kind, x, z, height, reach, { wild });
		}
	}
	return wrap('kit:grove', p);
}

/**
 * A thorny bramble clump, about 1 m across: breakable, and burnable by the
 * Ember spell. Pass `material` (vertex-coloured) to tint every bramble at
 * once, as world/ does for the colour-safe setting.
 */
export function bramble({ seed = 1, material }: { seed?: number; material?: Material } = {}): Group {
	const p = new Parts(seed);
	addBriar(p, 0.6, 0.72, 7);
	if (!material) return wrap('kit:bramble', p);
	const g = new Group();
	g.name = 'kit:bramble';
	g.add(p.build('kit:bramble:mesh', material));
	return g;
}

/** The side of the room a boundary stands on. */
export type Side = 'north' | 'south' | 'east' | 'west';

/** Heading of the way into the room from each side, radians. */
const INTO: Record<Side, number> = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 };

/** A spot `t` along a boundary and `o` across it. */
type Place = (t: number, o: number) => [number, number];

/** Dark ground outside a boundary, `reach` metres deep, so nothing beyond the trees hangs over the void. It laps under the doorways either side. */
function addForestFloor(p: Parts, place: Place, len: number, out: number, reach: number, burnt: boolean): void {
	// It starts just under the room's own floor.
	const [x0, z0] = place(-len / 2 - 1.2, out * -0.27);
	const [x1, z1] = place(len / 2 + 1.2, out * reach);
	// No tint: neighbouring boundaries' floors overlap, and must match where they do.
	p.add(new PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)).rotateX(-Math.PI / 2), { color: burnt ? 0x34302a : 0x1c3622, tint: 0, keep: true, at: [(x0 + x1) / 2, -0.08, (z0 + z1) / 2] });
}

/** The woods beyond a boundary, in two ranks: plain dark firs and crowns, bluer and taller further back. */
function addWoodsBeyond(p: Parts, place: Place, len: number, out: number, h: number, wild: number, burnt: boolean): void {
	addForestFloor(p, place, len, out, 5.5, burnt);
	if (burnt) {
		for (let t = -len / 2 + p.rng.next() * 2; t < len / 2; t += 2.4 + p.rng.next() * 1.2) {
			const [x, z] = place(t, out * (1.6 + p.rng.next() * 2.4));
			addBareTree(p, x, z, h * (1 + p.rng.next() * 0.4), 1);
		}
		return;
	}
	const cone = shape('nature:far-fir', () => new ConeGeometry(1, 1, 7, 1, true));
	for (const [back, gap, tall, low, high] of [[1.8, 1.7, 0.95, 0x1c4028, 0x3a6a38], [3.6, 2.1, 1.3, 0x1c3c34, 0x305c4c]] as const) {
		const count = Math.max(1, Math.round(len / gap));
		for (let i = 0; i < count; i++) {
			const [x, z] = place(-len / 2 + ((i + 0.2 + p.rng.next() * 0.6) / count) * len, out * (back + p.rng.next() * 0.6));
			const top = h * tall * (0.8 + p.rng.next() * 0.45);
			const r = 0.8 + p.rng.next() * 0.4;
			if (p.rng.next() < 0.4 + wild * 0.3) {
				for (const [y, k] of [[0.3, 1], [0.58, 0.74], [0.84, 0.44]] as const) p.add(cone, { color: high, top: low, tint: 0.14, at: [x, top * y, z], rot: [0, y * 9 + i, 0], scale: [r * k, top * 0.42, r * k] });
			} else {
				addClump(p, [x, top * 0.62, z], { size: [r * 1.15, top * 0.36, r * 1.15], core: low, low, high, leaves: 14 });
			}
		}
	}
}

/**
 * A boundary of trees and undergrowth along a wall span (forest rooms):
 * mixed trees for the tall sides, a low hedgerow for the camera side. With a
 * `side`, darker woods stand behind it so the room doesn't end in the void,
 * and a `landmark` can take the middle of the span.
 */
export function treeLine({ w, d, h, seed = 1, burnt = false, region = 'forest', wild = 0, side, landmark }: Footprint & Habitat & { side?: Side; landmark?: Landmark }): Group {
	const p = parts(seed, burnt);
	const along = w >= d;
	const len = along ? w : d;
	const thick = along ? d : w;
	const place: Place = (t, o) => (along ? [t, o] : [o, t]);
	/** Which way is out of the room, across the span. */
	const out = side === 'north' || side === 'west' ? -1 : 1;
	if (h < 1.2) {
		// Low hedge: bushes in a row, kept under the camera line.
		let t = -len / 2;
		while (t < len / 2 - 0.2) {
			const r = Math.min(0.42 + p.rng.next() * 0.3, (len / 2 - t) / 2 + 0.1);
			const [x, z] = place(t + r * 0.9, (p.rng.next() - 0.5) * thick * 0.3);
			const tall = h * (0.8 + p.rng.next() * 0.5);
			if (burnt) addBurntBrush(p, x, z, 0.45, h * 0.8);
			else addShrub(p, shrubFor(wild, p.rng.next()), x, z, [r * 1.25, tall, 0.55], { region, wild });
			t += r * 1.8;
		}
		if (side) addForestFloor(p, place, len, out, 3.4, burnt);
		if (side && !burnt) {
			// Low dark brush on the camera's side of the hedge.
			for (let u = -len / 2 + 0.5; u < len / 2; u += 1.1 + p.rng.next() * 0.5) {
				const [x, z] = place(u, out * (1.1 + p.rng.next() * 1.3));
				addClump(p, [x, 0.12, z], { size: [0.75, 0.42, 0.62], core: 0x16301c, low: 0x1c4028, high: 0x34603a, leaves: 11 });
			}
		}
		return wrap('kit:hedge', p);
	}
	/** Metres either way of the span's middle that the landmark needs to itself. */
	const clear = landmark && !burnt && side && len > LANDMARK_SPAN[landmark] + 2 ? LANDMARK_SPAN[landmark] / 2 : 0;
	const n = Math.max(1, Math.round(len / 1.8));
	let last: Species | null = null;
	for (let i = 0; i < n; i++) {
		const t = -len / 2 + (i + 0.5) * (len / n) + (p.rng.next() - 0.5) * 0.5;
		const [x, z] = place(t, (p.rng.next() - 0.5) * thick * 0.4);
		const height = h * (1.05 + p.rng.next() * 0.55);
		const crown = 0.95 + p.rng.next() * 0.45;
		let kind = speciesFor(region, wild, p.rng.next());
		// Two alike side by side read as a copy: roll again once.
		if (kind === last) kind = speciesFor(region, wild, p.rng.next());
		last = kind;
		if (Math.abs(t) < clear) continue;
		if (burnt) addBareTree(p, x, z, height, crown);
		else addSpecies(p, kind, x, z, height, crown, { rich: false, wild });
	}
	if (clear && landmark && side) {
		const [x, z] = place(0, out * (thick / 2));
		addLandmark(p, landmark, x, z, INTO[side], wild);
	}
	// Undergrowth closes the gaps between trunks.
	for (let i = 0; i < n * 2; i++) {
		const [x, z] = place(-len / 2 + ((i + p.rng.next()) / (n * 2)) * len, (p.rng.next() - 0.5) * thick);
		if (burnt) addBurntBrush(p, x, z, 0.5, 0.6, 5);
		else addShrub(p, shrubFor(wild, p.rng.next()), x, z, [0.62 + p.rng.next() * 0.14, 0.7 + p.rng.next() * 0.5, 0.58], { region, wild, leaves: 12 });
	}
	if (side) addWoodsBeyond(p, place, len, out, h, wild, burnt);
	return wrap('kit:tree-line', p);
}

/** Dense bushes filling a footprint, up to `h` tall: thickets and forest hedges. */
export function thicket({ w, d, h, seed = 1, burnt = false, region = 'forest', wild = 0 }: Footprint & Habitat): Group {
	const p = parts(seed, burnt);
	const nx = Math.max(1, Math.round(w / 1.1));
	const nz = Math.max(1, Math.round(d / 1.1));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const x = -w / 2 + (i + 0.5) * (w / nx) + (p.rng.next() - 0.5) * 0.3;
			const z = -d / 2 + (j + 0.5) * (d / nz) + (p.rng.next() - 0.5) * 0.3;
			const r = Math.min(w / nx, d / nz) * 0.62 + 0.15;
			if (burnt) addBurntBrush(p, x, z, r, h * 0.6);
			else addShrub(p, shrubFor(wild, p.rng.next()), x, z, [r, h * (0.86 + p.rng.next() * 0.26), r], { region, wild, leaves: 24 });
		}
	}
	return wrap('kit:thicket', p);
}

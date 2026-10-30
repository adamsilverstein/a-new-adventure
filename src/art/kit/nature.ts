import {
	BoxGeometry,
	ConeGeometry,
	type Material,
	CylinderGeometry,
	DodecahedronGeometry,
	Group,
	IcosahedronGeometry,
	OctahedronGeometry,
	SphereGeometry,
	TorusGeometry,
} from 'three';
import { PALETTE } from '../palette';
import { charred, lumpy, Parts } from './parts';

/** Footprint of a block-sized piece: width along x, depth along z, height. */
export interface Footprint {
	w: number;
	d: number;
	h: number;
	seed?: number;
	/** Burnt by fire (a scorched room state): charcoal and ash, trees bare. */
	burnt?: boolean;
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

/** A burnt tree: a blackened trunk and a few bare branches, no crown. */
function addDeadTree(p: Parts, x: number, z: number, height: number, crown: number, seed: number): void {
	const trunkH = height * 0.7;
	const trunkR = 0.1 + crown * 0.08;
	p.add(lumpy(new CylinderGeometry(trunkR * 0.45, trunkR * 1.1, trunkH, 6, 2), 0.06, seed), { color: PALETTE.barkDark, top: PALETTE.bark, at: [x, trunkH / 2, z] });
	const branches = 3 + Math.floor(p.rng.next() * 2);
	for (let i = 0; i < branches; i++) {
		const a = (i / branches) * Math.PI * 2 + p.rng.next();
		const len = crown * (0.6 + p.rng.next() * 0.5);
		const y = trunkH * (0.55 + p.rng.next() * 0.4);
		const tilt = 0.6 + p.rng.next() * 0.5;
		p.add(new ConeGeometry(trunkR * 0.35, len, 4), {
			color: PALETTE.barkDark,
			at: [x + Math.sin(a) * len * 0.35 * Math.sin(tilt), y + len * 0.45 * Math.cos(tilt), z + Math.cos(a) * len * 0.35 * Math.sin(tilt)],
			rot: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt],
		});
	}
}

/** One tree into `p`, its trunk base at (x, z). Round crowns in the village, round or pine in the forest; bare when burnt. */
function addTree(p: Parts, x: number, z: number, height: number, crown: number, pine: boolean, seed: number, burnt = false): void {
	if (burnt) {
		addDeadTree(p, x, z, height, crown, seed);
		return;
	}
	const trunkH = pine ? height * 0.35 : height * 0.5;
	const trunkR = 0.12 + crown * 0.1;
	p.add(new CylinderGeometry(trunkR * 0.75, trunkR * 1.15, trunkH, 7), { color: PALETTE.barkDark, top: PALETTE.bark, at: [x, trunkH / 2, z] });
	// Root flare so the trunk sits in the ground instead of on it.
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * Math.PI * 2 + seed;
		p.add(new ConeGeometry(trunkR * 0.55, trunkR * 2.2, 5), {
			color: PALETTE.barkDark,
			at: [x + Math.sin(a) * trunkR * 0.9, trunkR * 0.5, z + Math.cos(a) * trunkR * 0.9],
			rot: [Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1],
		});
	}
	if (pine) {
		const tiers = 3;
		for (let i = 0; i < tiers; i++) {
			const r = crown * (1 - i * 0.24);
			const th = (height - trunkH * 0.6) / tiers + 0.35;
			const y = trunkH * 0.6 + i * (th - 0.35) + th / 2;
			p.add(lumpy(new ConeGeometry(r, th, 8, 1), 0.08, seed + i), {
				color: PALETTE.leafDark,
				top: i === tiers - 1 ? PALETTE.leaf : PALETTE.leafDark,
				at: [x, y, z],
				rot: [0, p.rng.next() * 3, 0],
			});
		}
		return;
	}
	// Rounded crown from a few lumpy blobs, dark underneath and sunlit on top.
	const blobs = 3 + Math.floor(p.rng.next() * 3);
	const cy = trunkH + crown * 0.55;
	for (let i = 0; i < blobs; i++) {
		const a = (i / blobs) * Math.PI * 2 + p.rng.next();
		const off = i === 0 ? 0 : crown * 0.5;
		const r = crown * (i === 0 ? 0.95 : 0.6 + p.rng.next() * 0.2);
		p.add(lumpy(new IcosahedronGeometry(r, 0), 0.22, seed * 31 + i), {
			color: PALETTE.leafDark,
			top: PALETTE.leafLight,
			tint: 0.1,
			at: [x + Math.sin(a) * off, cy + (i === 0 ? crown * 0.25 : p.rng.next() * crown * 0.35), z + Math.cos(a) * off],
			scale: [1, 0.85, 1],
		});
	}
}

/** A single tree. `height` is the top of the crown. */
export function tree({ height = 4, crown = 1.4, pine = false, seed = 1 }: { height?: number; crown?: number; pine?: boolean; seed?: number } = {}): Group {
	const p = new Parts(seed);
	addTree(p, 0, 0, height, crown, pine, seed);
	return wrap('kit:tree', p);
}

/**
 * Trees filling a block footprint (a `tree` block): one tree for a small
 * block, a row or a small grove for a long or wide one. Crowns reach past the
 * footprint a little, the trunks stay inside the collider.
 */
export function grove({ w, d, h, seed = 1, burnt = false }: Footprint, area: Area = 'forest'): Group {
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
			const pine = area === 'forest' && p.rng.next() < 0.35;
			const height = h * (1.15 + p.rng.next() * 0.35);
			addTree(p, x, z, height, crown * (0.9 + p.rng.next() * 0.2), pine, seed + i * 7 + j * 13, burnt);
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
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + p.rng.next();
		const r = i === 0 ? 0 : 0.28;
		p.add(lumpy(new DodecahedronGeometry(0.3 + p.rng.next() * 0.08, 0), 0.25, seed * 7 + i), {
			color: PALETTE.leafDark,
			top: PALETTE.bramble,
			tint: 0.12,
			at: [Math.sin(a) * r, 0.32 + (i === 0 ? 0.22 : p.rng.next() * 0.12), Math.cos(a) * r],
		});
	}
	// Thorny canes arching out of the clump.
	for (let i = 0; i < 5; i++) {
		const a = p.rng.next() * Math.PI * 2;
		p.add(new TorusGeometry(0.32, 0.025, 3, 5, Math.PI * 0.8), {
			color: PALETTE.thorn,
			at: [Math.sin(a) * 0.25, 0.35, Math.cos(a) * 0.25],
			rot: [0, a, Math.PI / 2 - 0.3],
		});
	}
	for (let i = 0; i < 10; i++) {
		const a = p.rng.next() * Math.PI * 2;
		const y = 0.2 + p.rng.next() * 0.55;
		p.add(new ConeGeometry(0.035, 0.18, 3), {
			color: PALETTE.thorn,
			top: 0xe8d8b0,
			at: [Math.sin(a) * 0.5, y, Math.cos(a) * 0.5],
			rot: [Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4],
		});
	}
	for (let i = 0; i < 4; i++) {
		const a = p.rng.next() * Math.PI * 2;
		p.add(new OctahedronGeometry(0.05, 0), { color: PALETTE.mushroom, at: [Math.sin(a) * 0.4, 0.45 + p.rng.next() * 0.3, Math.cos(a) * 0.4] });
	}
	if (!material) return wrap('kit:bramble', p);
	const g = new Group();
	g.name = 'kit:bramble';
	g.add(p.build('kit:bramble:mesh', material));
	return g;
}

/** A rock, sized to its footprint. Mossy on top in the forest. */
export function rock({ w, d, h, seed = 1 }: Footprint, area: Area = 'forest'): Group {
	const p = new Parts(seed);
	addRock(p, 0, 0, w, d, h, area, seed);
	return wrap('kit:rock', p);
}

function addRock(p: Parts, x: number, z: number, w: number, d: number, h: number, area: Area, seed: number): void {
	p.add(lumpy(new DodecahedronGeometry(0.5, 0), 0.15, seed), {
		color: PALETTE.stoneDark,
		top: area === 'forest' ? 0x8e9a74 : PALETTE.stone,
		tint: 0.08,
		at: [x, h * 0.42, z],
		scale: [w, h, d],
		rot: [0, p.rng.next() * Math.PI, 0],
	});
}

/** Low rubble or a cairn of stones filling a footprint (`rubble` blocks). */
export function rockPile({ w, d, h, seed = 1, burnt = false }: Footprint, area: Area = 'forest'): Group {
	const p = parts(seed, burnt);
	const n = Math.max(1, Math.min(6, Math.round((w * d) / 0.35)));
	if (n === 1) addRock(p, 0, 0, w, d, h, area, seed);
	for (let i = 0; n > 1 && i < n; i++) {
		const s = 0.45 + p.rng.next() * 0.35;
		const x = (p.rng.next() - 0.5) * w * 0.55;
		const z = (p.rng.next() - 0.5) * d * 0.55;
		addRock(p, x, z, w * s, d * s, h * (0.7 + p.rng.next() * 0.5), area, seed + i * 17);
	}
	return wrap('kit:rock-pile', p);
}

/** A cut stump with its rings showing; burnt, a blackened stump still glowing at the heart. */
export function stump({ seed = 1, burnt = false, w = 0.84, h = 0.45 }: { seed?: number; burnt?: boolean; w?: number; h?: number } = {}): Group {
	const p = parts(seed, burnt);
	const r = w / 2;
	p.add(lumpy(new CylinderGeometry(r * 0.76, r, h, 9), burnt ? 0.14 : 0.06, seed), { color: PALETTE.barkDark, top: PALETTE.bark, at: [0, h / 2, 0] });
	if (burnt) {
		// Charred top, split, with embers in the cracks.
		p.add(new CylinderGeometry(r * 0.72, r * 0.72, 0.02, 9), { color: 0x1a1410, at: [0, h + 0.01, 0] });
		for (let i = 0; i < 3; i++) {
			const a = p.rng.next() * Math.PI * 2;
			p.add(new BoxGeometry(r * 0.9, 0.025, 0.05), { color: PALETTE.ember, top: 0xffd080, at: [Math.sin(a) * r * 0.2, h + 0.025, Math.cos(a) * r * 0.2], rot: [0, a, 0], keep: true });
		}
		return wrap('kit:stump', p);
	}
	p.add(new CylinderGeometry(r * 0.72, r * 0.72, 0.02, 9), { color: 0xd8b07a, at: [0, h + 0.01, 0] });
	p.add(new TorusGeometry(r * 0.4, 0.018, 3, 12), { color: 0xa87a4a, at: [0, h + 0.025, 0], rot: [Math.PI / 2, 0, 0] });
	return wrap('kit:stump', p);
}

/**
 * The rotten log (3 m along x, about 1.1 m tall): hollow ends, moss on top
 * and a few mushrooms. Cracks are the caller's, since they spread with hits.
 */
export function rottenLog({ length = 3, seed = 1 }: { length?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(lumpy(new CylinderGeometry(0.52, 0.56, length, 10, 3), 0.05, seed), {
		color: PALETTE.barkDark,
		top: PALETTE.moss,
		at: [0, 0.52, 0],
		rot: [0, 0, Math.PI / 2],
		scale: [1, 1, 0.68],
	});
	for (const sx of [-1, 1]) {
		p.add(new CylinderGeometry(0.4, 0.4, 0.03, 10), { color: 0x2a1a10, at: [(sx * length) / 2 + sx * 0.005, 0.52, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.68] });
		p.add(new TorusGeometry(0.46, 0.06, 4, 10), { color: 0xc89a62, at: [(sx * length) / 2, 0.52, 0], rot: [0, Math.PI / 2, 0], scale: [1, 1, 0.68] });
	}
	for (let i = 0; i < 4; i++) {
		const x = (p.rng.next() - 0.5) * length * 0.8;
		p.add(new CylinderGeometry(0.02, 0.025, 0.12, 5), { color: 0xf0e4c8, at: [x, 1.0, 0.18] });
		p.add(new SphereGeometry(0.08, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), { color: PALETTE.mushroom, at: [x, 1.06, 0.18] });
	}
	return wrap('kit:rotten-log', p);
}

/**
 * A boundary of trees and undergrowth along a wall span (forest rooms):
 * trunks and crowns for the tall sides, a low hedge for the camera side.
 */
export function treeLine({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const along = w >= d;
	const len = along ? w : d;
	const thick = along ? d : w;
	const place = (t: number, o: number): [number, number] => (along ? [t, o] : [o, t]);
	if (h < 1.2) {
		// Low hedge: bushes in a row, kept under the camera line.
		const n = Math.max(1, Math.round(len / 0.9));
		for (let i = 0; i < n; i++) {
			const [x, z] = place(-len / 2 + (i + 0.5) * (len / n), (p.rng.next() - 0.5) * thick * 0.3);
			p.add(lumpy(new IcosahedronGeometry(0.55, 0), burnt ? 0.4 : 0.2, seed + i), {
				color: PALETTE.leafDark,
				top: PALETTE.leaf,
				at: [x, h * 0.55, z],
				scale: burnt ? [0.8, (h + 0.1) / 1.4, 0.7] : [1.1, (h + 0.2) / 1.1, 1],
			});
		}
		return wrap('kit:hedge', p);
	}
	const n = Math.max(1, Math.round(len / 1.8));
	for (let i = 0; i < n; i++) {
		const [x, z] = place(-len / 2 + (i + 0.5) * (len / n) + (p.rng.next() - 0.5) * 0.5, (p.rng.next() - 0.5) * thick * 0.4);
		addTree(p, x, z, h * (1.25 + p.rng.next() * 0.35), 1.05 + p.rng.next() * 0.3, p.rng.next() < 0.3, seed + i * 5, burnt);
	}
	// Undergrowth closes the gaps between trunks.
	for (let i = 0; i < n * 2; i++) {
		const [x, z] = place(-len / 2 + p.rng.next() * len, (p.rng.next() - 0.5) * thick);
		p.add(lumpy(new IcosahedronGeometry(0.6, 0), burnt ? 0.4 : 0.25, seed * 3 + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [x, burnt ? 0.25 : 0.45, z], scale: burnt ? [0.9, 0.5, 0.8] : [1.2, 0.9, 1] });
	}
	return wrap('kit:tree-line', p);
}

/** Dense bushes filling a footprint, up to `h` tall: thickets and forest hedges. */
export function thicket({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const nx = Math.max(1, Math.round(w / 1.1));
	const nz = Math.max(1, Math.round(d / 1.1));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const x = -w / 2 + (i + 0.5) * (w / nx) + (p.rng.next() - 0.5) * 0.3;
			const z = -d / 2 + (j + 0.5) * (d / nz) + (p.rng.next() - 0.5) * 0.3;
			const r = Math.min(w / nx, d / nz) * 0.62 + 0.15;
			// Burnt brush is a shrunken, ragged black skeleton of the bush.
			const k = burnt ? 0.55 : 1;
			p.add(lumpy(new IcosahedronGeometry(r * k, 0), burnt ? 0.45 : 0.22, seed + i * 11 + j), {
				color: PALETTE.leafDark,
				top: p.rng.next() < 0.5 ? PALETTE.leaf : PALETTE.moss,
				tint: 0.1,
				at: [x, h * 0.5 * k, z],
				scale: [1, (h * k) / (r * k * 2) + 0.1, 1],
			});
		}
	}
	return wrap('kit:thicket', p);
}

/** A felled log lying along the long side of its footprint. */
export function log({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const len = along ? w : d;
	const r = Math.min(h, along ? d : w) / 2;
	p.add(lumpy(new CylinderGeometry(r * 0.95, r, len, 9, 2), 0.04, seed), { color: PALETTE.barkDark, top: PALETTE.bark, at: [0, r, 0], rot: along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0] });
	for (const s of [-1, 1]) {
		p.add(new CylinderGeometry(r * 0.85, r * 0.85, 0.03, 9), { color: 0xd8b07a, at: along ? [(s * len) / 2, r, 0] : [0, r, (s * len) / 2], rot: along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0] });
	}
	// A broken-off branch stub.
	p.add(new CylinderGeometry(r * 0.25, r * 0.35, r * 1.4, 6), { color: PALETTE.bark, at: along ? [len * 0.2, r * 1.6, 0] : [0, r * 1.6, len * 0.2], rot: [0.3, 0, 0.4] });
	return wrap('kit:log', p);
}

/** A ring of stones with crossed logs and embers. */
export function campfire({ w, d, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const r = Math.min(w, d) / 2;
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2;
		p.add(lumpy(new DodecahedronGeometry(r * 0.22, 0), 0.2, seed + i), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [Math.sin(a) * r * 0.8, r * 0.1, Math.cos(a) * r * 0.8], scale: [1, 0.7, 1] });
	}
	for (let i = 0; i < 3; i++) {
		p.add(new CylinderGeometry(0.06, 0.07, r * 1.2, 6), { color: PALETTE.barkDark, top: 0x2a1a10, at: [0, 0.12, 0], rot: [Math.PI / 2 - 0.25, (i / 3) * Math.PI, 0] });
	}
	p.add(new SphereGeometry(r * 0.3, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), { color: 0x2a1a10, at: [0, 0.02, 0], scale: [1, 0.4, 1] });
	p.add(new ConeGeometry(0.12, 0.35, 5), { color: PALETTE.ember, top: 0xffe08a, at: [0, 0.3, 0] });
	return wrap('kit:campfire', p);
}

/** Split logs stacked in a pile. */
export function woodpile({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const len = along ? d : w;
	const width = along ? w : d;
	const per = Math.max(2, Math.floor(width / 0.28));
	const rows = Math.max(1, Math.floor(h / 0.25));
	for (let row = 0; row < rows; row++) {
		const n = per - row;
		for (let i = 0; i < n; i++) {
			const t = -width / 2 + 0.14 + (i + row * 0.5) * 0.28;
			p.add(new CylinderGeometry(0.13, 0.13, len * 0.95, 6), {
				color: PALETTE.bark,
				top: 0xc89a62,
				at: along ? [t, 0.13 + row * 0.23, 0] : [0, 0.13 + row * 0.23, t],
				rot: along ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2],
			});
		}
	}
	return wrap('kit:woodpile', p);
}

/** Loose stones at given spots ([x, y, z, size] each), in one mesh: spilled rubble, thrown masonry. */
export function stones({ at, colour = PALETTE.stoneDark, seed = 1 }: { at: readonly (readonly [number, number, number, number])[]; colour?: number; seed?: number }): Group {
	const p = new Parts(seed);
	for (const [x, y, z, size] of at) {
		p.add(lumpy(new DodecahedronGeometry(size * 0.6, 0), 0.2, seed + Math.round(x * 100)), { color: colour, top: PALETTE.stone, at: [x, y, z], rot: [0.3, x, 0.2], scale: [1, 0.7, 1] });
	}
	return wrap('kit:stones', p);
}

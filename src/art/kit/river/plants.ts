import type { Group} from 'three';
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, type Parts } from '../parts';
import { parts, RIVER, wrap } from './common';

export interface PlantFootprint {
	w: number;
	d: number;
	/** Height of the tallest reeds or willow crowns. */
	h?: number;
	seed?: number;
	/** Burnt in a fight (a scorched state): black stubs and bare boughs. */
	burnt?: boolean;
}

/** One reed clump at (x, z): blades, a cattail or two, or charred stubs when burnt. */
function addClump(p: Parts, x: number, z: number, h: number, burnt: boolean): void {
	const blades = 5 + Math.floor(p.rng.next() * 3);
	for (let k = 0; k < blades; k++) {
		const a = p.rng.next() * Math.PI * 2;
		const r = p.rng.next() * 0.12;
		const bh = h * (burnt ? 0.15 + p.rng.next() * 0.25 : 0.55 + p.rng.next() * 0.45);
		const lean = 0.08 + p.rng.next() * 0.25;
		p.add(new ConeGeometry(0.035, bh, 3, 1, true), {
			color: RIVER.reed,
			top: burnt ? 0x2a221c : RIVER.reedTop,
			at: [x + Math.sin(a) * r, bh / 2 - 0.02, z + Math.cos(a) * r],
			rot: [Math.cos(a) * lean, p.rng.next() * 3, -Math.sin(a) * lean],
		});
	}
	if (burnt) {
		// A glowing ember or two left in the stubble.
		if (p.rng.next() < 0.35) p.add(new OctahedronGeometry(0.05, 0), { color: PALETTE.ember, top: 0xffd080, at: [x, 0.04, z], scale: [1, 0.5, 1], keep: true });
		return;
	}
	if (p.rng.next() < 0.6) {
		const sh = h * (0.8 + p.rng.next() * 0.25);
		const sx = x + (p.rng.next() - 0.5) * 0.1;
		const sz = z + (p.rng.next() - 0.5) * 0.1;
		p.add(new CylinderGeometry(0.012, 0.016, sh, 3, 1, true), { color: RIVER.reed, at: [sx, sh / 2, sz] });
		p.add(new CylinderGeometry(0.045, 0.045, 0.22, 5), { color: RIVER.cattail, top: 0x7a5030, at: [sx, sh - 0.08, sz] });
	}
}

/**
 * A reed bed filling a footprint: dense clumps, tall and pale-tipped, with
 * brown cattails. Reeds that close a channel (an `overgrown` state) are this
 * piece on the channel's block. Burnt, they are black stubble with embers.
 */
export function reeds({ w, d, h = 1.3, seed = 1, burnt = false }: PlantFootprint): Group {
	const p = parts(seed, burnt);
	const n = Math.min(70, Math.max(2, Math.round(w * d * 2.2)));
	const nx = Math.max(1, Math.round(Math.sqrt((n * w) / d)));
	const nz = Math.max(1, Math.ceil(n / nx));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const x = -w / 2 + ((i + 0.5 + (p.rng.next() - 0.5) * 0.7) * w) / nx;
			const z = -d / 2 + ((j + 0.5 + (p.rng.next() - 0.5) * 0.7) * d) / nz;
			addClump(p, x, z, h * (0.75 + p.rng.next() * 0.35), burnt);
		}
	}
	return wrap('kit:reeds', p);
}

/** One willow into `p`: a leaning trunk, a soft crown and a curtain of hanging boughs. Bare and drooping when burnt. */
function addWillow(p: Parts, x: number, z: number, height: number, crown: number, seed: number, burnt: boolean): void {
	const trunkH = height * 0.55;
	const lean = (p.rng.next() - 0.5) * 0.25;
	const tr = 0.16 + crown * 0.06;
	p.add(lumpy(new CylinderGeometry(tr * 0.7, tr * 1.2, trunkH, 7, 3), 0.08, seed), { color: 0x3e3228, top: RIVER.willowBark, at: [x, trunkH / 2, z], rot: [0, 0, lean] });
	// Roots gripping the bank.
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + seed;
		p.add(new ConeGeometry(tr * 0.5, tr * 2.6, 4), { color: 0x3e3228, at: [x + Math.sin(a) * tr, tr * 0.5, z + Math.cos(a) * tr], rot: [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2] });
	}
	const cx = x - (Math.sin(lean) * trunkH) / 2;
	const cy = trunkH + crown * 0.25;
	if (!burnt) {
		for (let i = 0; i < 4; i++) {
			const a = (i / 4) * Math.PI * 2 + p.rng.next();
			const off = i === 0 ? 0 : crown * 0.45;
			p.add(lumpy(new IcosahedronGeometry(crown * (i === 0 ? 0.75 : 0.5), 0), 0.2, seed * 17 + i), {
				color: RIVER.willow,
				top: RIVER.willowLight,
				tint: 0.08,
				at: [cx + Math.sin(a) * off, cy + crown * 0.15, z + Math.cos(a) * off],
				scale: [1, 0.5, 1],
			});
		}
	}
	if (burnt) {
		// Bare boughs arching out from the trunk top, dead strands hanging from their ends.
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2 + p.rng.next() * 0.4;
			const len = crown * (0.8 + p.rng.next() * 0.3);
			p.add(new ConeGeometry(tr * 0.3, len, 4), {
				color: 0x2a221c,
				top: 0x3e3228,
				at: [cx + Math.sin(a) * len * 0.42, trunkH + len * 0.25, z + Math.cos(a) * len * 0.42],
				rot: [Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1],
			});
			const sl = height * 0.35;
			p.add(new ConeGeometry(0.03, sl, 3), { color: 0x1e1814, at: [cx + Math.sin(a) * len * 0.85, trunkH + len * 0.45 - sl / 2, z + Math.cos(a) * len * 0.85], rot: [Math.PI, 0, 0] });
		}
		return;
	}
	// The curtain: long thin boughs hanging from the crown's rim nearly to the ground.
	const strands = 30;
	for (let i = 0; i < strands; i++) {
		const a = (i / strands) * Math.PI * 2 + p.rng.next() * 0.15;
		const r = crown * (0.7 + p.rng.next() * 0.3);
		const top = cy + crown * 0.05;
		const bottom = Math.max(0.3, height * 0.1 + p.rng.next() * 0.45);
		const len = top - bottom;
		p.add(new ConeGeometry(0.1 + p.rng.next() * 0.05, len, 3, 1, true), {
			color: RIVER.willowLight,
			top: RIVER.willow,
			tint: 0.1,
			at: [cx + Math.sin(a) * r, bottom + len / 2, z + Math.cos(a) * r],
			rot: [Math.PI + Math.cos(a) * 0.1, p.rng.next() * 3, -Math.sin(a) * 0.1],
		});
	}
}

/** A single weeping willow. `height` is the top of the crown. */
export function willow({ height = 4.2, crown = 1.6, seed = 1, burnt = false }: { height?: number; crown?: number; seed?: number; burnt?: boolean } = {}): Group {
	const p = parts(seed, burnt);
	addWillow(p, 0, 0, height, crown, seed, burnt);
	return wrap('kit:willow', p);
}

/**
 * Willows filling a block (a river `tree` block): one for a small block, a row
 * along a bank for a long one. Curtains reach a little past the footprint.
 */
export function willows({ w, d, h = 3, seed = 1, burnt = false }: PlantFootprint): Group {
	const p = parts(seed, burnt);
	const spacing = 2.6;
	const nx = Math.max(1, Math.round(w / spacing));
	const nz = Math.max(1, Math.round(d / spacing));
	const cell = Math.min(w / nx, d / nz);
	const crown = Math.min(1.8, Math.max(0.7, cell * 0.55));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const x = -w / 2 + (i + 0.5) * (w / nx) + (p.rng.next() - 0.5) * (w / nx) * 0.2;
			const z = -d / 2 + (j + 0.5) * (d / nz) + (p.rng.next() - 0.5) * (d / nz) * 0.2;
			addWillow(p, x, z, h * (1.15 + p.rng.next() * 0.3), crown * (0.9 + p.rng.next() * 0.2), seed + i * 7 + j * 13, burnt);
		}
	}
	return wrap('kit:willows', p);
}

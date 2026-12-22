import type { Group } from 'three';
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import { lumpy, type Parts } from '../parts';
import { parts, RIVER, wrap } from './common';
import { frond, type Point, turned } from './joinery';

export interface PlantFootprint {
	w: number;
	d: number;
	/** Height of the tallest reeds or willow crowns. */
	h?: number;
	seed?: number;
	/** Burnt in a fight (a scorched state): black stubs and bare boughs. */
	burnt?: boolean;
}

/**
 * One reed clump at (x, z): arching blades round one or two seed heads, a brown cattail or a pale
 * feathered plume. Charred stubs when burnt.
 */
export function addClump(p: Parts, x: number, z: number, h: number, burnt: boolean, blades = 9, y = 0): void {
	const n = blades - Math.floor(p.rng.next() * 3);
	for (let k = 0; k < n; k++) {
		const a = (k / n) * Math.PI * 2 + p.rng.next() * 0.8;
		const s = Math.sin(a);
		const c = Math.cos(a);
		const r = p.rng.next() * 0.09;
		const bh = h * (burnt ? 0.15 + p.rng.next() * 0.25 : 0.5 + p.rng.next() * 0.45);
		const lean = bh * (0.12 + p.rng.next() * 0.38);
		const at = (out: number, up: number): Point => [x + s * (r + out), y + up - 0.02, z + c * (r + out)];
		// Stubs are snapped off short; whole blades bend over at the tip.
		const path = burnt ? [at(0, 0), at(lean * 0.3, bh)] : [at(0, 0), at(lean * 0.35, bh * 0.62), at(lean, bh)];
		p.add(frond(path, burnt ? [0.035, 0] : [0.034, 0.042, 0], [c, 0, -s], [s, 0, c]), { color: k % 3 ? RIVER.reed : 0x55752a, top: burnt ? 0x2a221c : k % 3 ? RIVER.reedTop : 0x9ab050 });
	}
	if (burnt) {
		// A glowing ember or two left in the stubble.
		if (p.rng.next() < 0.35) p.add(new OctahedronGeometry(0.05, 0), { color: PALETTE.ember, top: 0xffd080, at: [x, 0.04, z], scale: [1, 0.5, 1], keep: true });
		return;
	}
	const heads = blades < 7 ? 1 : 1 + Math.round(p.rng.next());
	for (let k = 0; k < heads; k++) {
		const sh = h * (0.82 + p.rng.next() * 0.25);
		const a = p.rng.next() * Math.PI * 2;
		const [sx, sz] = [x + Math.sin(a) * 0.07, z + Math.cos(a) * 0.07];
		const rot: Point = [Math.cos(a) * 0.09, 0, -Math.sin(a) * 0.09];
		const up = (d: number): Point => [sx + Math.sin(a) * 0.09 * d, y + d, sz + Math.cos(a) * 0.09 * d];
		p.add(new CylinderGeometry(0.012, 0.016, sh, 3, 1, true), { color: RIVER.reed, top: 0xa8a860, at: up(sh / 2), rot });
		if (p.rng.next() < 0.62) {
			p.add(turned([[0.012, 0], [0.05, 0.035], [0.05, 0.2], [0.012, 0.24]], 6), { color: 0x4a2c18, top: 0x86583a, at: up(sh - 0.22), rot });
			p.add(new ConeGeometry(0.012, 0.13, 3, 1, true), { color: RIVER.reedTop, at: up(sh + 0.07), rot });
		} else {
			// The plume: one soft feather, ragged down its edges, nodding away from the clump.
			const [s, c] = [Math.sin(a), Math.cos(a)];
			const f = (d: number, out: number): Point => {
				const [bx, by, bz] = up(sh - 0.16 + d);
				return [bx + s * out, by, bz + c * out];
			};
			p.add(frond([f(0, 0), f(0.09, 0.01), f(0.14, 0.02), f(0.23, 0.06), f(0.29, 0.13), f(0.28, 0.24)], [0.012, 0.06, 0.035, 0.058, 0.035, 0], [c, 0, -s], [s, 0.5, c]), { color: 0xb09868, top: 0xe8d8a8, tint: 0.12 });
		}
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
	// A big bed is read as a mass, so its clumps can be thinner.
	const blades = n > 30 ? 5 : n > 14 ? 7 : 9;
	const nx = Math.max(1, Math.round(Math.sqrt((n * w) / d)));
	const nz = Math.max(1, Math.ceil(n / nx));
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < nz; j++) {
			const x = -w / 2 + ((i + 0.5 + (p.rng.next() - 0.5) * 0.7) * w) / nx;
			const z = -d / 2 + ((j + 0.5 + (p.rng.next() - 0.5) * 0.7) * d) / nz;
			addClump(p, x, z, h * (0.75 + p.rng.next() * 0.35), burnt, blades);
		}
	}
	return wrap('kit:reeds', p);
}

/**
 * One willow into `p`: a gnarled trunk forking into boughs, a crown of arching fronds and a curtain
 * of leafy strands. Bare and drooping when burnt. `strands` sets how full the curtain is.
 */
function addWillow(p: Parts, x: number, z: number, height: number, crown: number, seed: number, burnt: boolean, strands: number): void {
	const trunkH = height * 0.52;
	const tr = 0.16 + crown * 0.06;
	const la = p.rng.next() * Math.PI * 2;
	const lean = trunkH * (0.06 + p.rng.next() * 0.1);
	const [lx, lz] = [Math.sin(la) * lean, Math.cos(la) * lean];
	const [cx, cz] = [x + lx, z + lz];
	const bark = { color: 0x3e3228, top: RIVER.willowBark, tint: 0.14 };
	p.add(lumpy(tapered([[x, -0.1, z], [x - lx * 0.4, trunkH * 0.35, z - lz * 0.4], [x + lx * 0.5, trunkH * 0.7, z + lz * 0.5], [cx, trunkH, cz]], tr * 1.25, tr * 0.8, 4, 7), 0.05, seed), bark);
	// Roots gripping the bank, and ridges of bark running up from them.
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + seed;
		const [s, c] = [Math.sin(a), Math.cos(a)];
		p.add(tapered([[x + s * tr * 2.7, -0.05, z + c * tr * 2.7], [x + s * tr * 1.7, tr * 0.35, z + c * tr * 1.7], [x + s * tr * 0.95 - lx * 0.25, trunkH * 0.32, z + c * tr * 0.95 - lz * 0.25]], tr * 0.16, tr * 0.3, 3, 4), bark);
	}
	const top = trunkH + crown * 0.8;
	const boughs = burnt ? 7 : 4;
	for (let i = 0; i < boughs; i++) {
		const a = (i / boughs) * Math.PI * 2 + p.rng.next() * 0.4;
		const [s, c] = [Math.sin(a), Math.cos(a)];
		const r = crown * (0.75 + p.rng.next() * 0.25);
		const out = (k: number, y: number): Point => [cx + s * r * k, y, cz + c * r * k];
		p.add(tapered([out(0, trunkH - 0.15), out(0.4, trunkH + crown * 0.42), out(burnt ? 1 : 0.8, trunkH + crown * (burnt ? 0.3 : 0.4))], tr * 0.42, tr * 0.12, burnt ? 4 : 2, 4), burnt ? { color: 0x2a221c, top: 0x3e3228 } : bark);
		if (!burnt) continue;
		// Dead withies hanging from each bare bough.
		for (const k of [0.6, 0.85, 1]) {
			const sl = height * (0.2 + p.rng.next() * 0.25);
			const y = trunkH + crown * (0.42 - k * 0.12);
			p.add(frond([out(k, y), out(k + 0.06, y - sl * 0.5), out(k, y - sl)], [0.02, 0.016, 0], [c, 0, -s], [s, 0, c]), { color: 0x1e1814 });
		}
	}
	if (burnt) return;
	// The crown: three or four heads of foliage at different heights, each spilling fronds over like a fountain.
	const heads = 3;
	const turn = p.rng.next() * Math.PI * 2;
	for (let m = 0; m <= heads; m++) {
		const ma = turn + (m / heads) * Math.PI * 2;
		const off = m < heads ? crown * 0.4 : 0;
		const [hx, hz] = [cx + Math.sin(ma) * off, cz + Math.cos(ma) * off];
		const hy = m < heads ? top - crown * (0.2 + p.rng.next() * 0.16) : top;
		const hr = crown * (m < heads ? 0.68 : 0.6);
		const n = m < heads ? 4 : 6;
		for (let i = 0; i < n; i++) {
			// The outer heads spill outwards only; the middle one all round.
			const a = m < heads ? ma + ((i - (n - 1) / 2) / n) * Math.PI * 1.15 : (i / n) * Math.PI * 2 + turn;
			const b = a + (p.rng.next() - 0.5) * 0.3;
			const [s, c] = [Math.sin(b), Math.cos(b)];
			const drop = 0.75 + p.rng.next() * 0.45;
			const f = (k: number, y: number): Point => [hx + s * hr * k, hy + hr * y, hz + c * hr * k];
			p.add(frond([f(-0.22, -0.1 - (i % 2) * 0.05), f(0.35, 0.02), f(0.78, -0.3), f(0.98, -0.62 * drop - 0.1), f(1.02, -1.25 * drop - 0.1)], [hr * 0.2, hr * 0.3, hr * 0.22, hr * 0.25, 0], [c, 0, -s], [s * 0.4, 0.92, c * 0.4]), {
				color: 0x55802e,
				top: [RIVER.willowLight, 0xa8c45a, 0x8cb04a][(i + m) % 3],
				tint: 0.12,
			});
		}
	}
	// Shade under the fronds, so the crown is never see-through.
	p.add(lumpy(new IcosahedronGeometry(crown * 0.78, 1), 0.12, seed * 17), { color: 0x35561f, top: RIVER.willow, tint: 0.1, at: [cx, top - crown * 0.5, cz], scale: [1, 0.5, 1] });
	// The curtain: strands of narrow leaves, wide and thin by turns, nearly to the ground.
	for (let i = 0; i < strands; i++) {
		const a = (i / strands) * Math.PI * 2 + p.rng.next() * 0.15;
		const [s, c] = [Math.sin(a), Math.cos(a)];
		const r = crown * (0.72 + p.rng.next() * 0.3);
		const from = top - crown * (0.45 + p.rng.next() * 0.2);
		const len = from - Math.max(0.25, height * 0.08 + p.rng.next() * 0.6);
		const w = 0.05 + p.rng.next() * 0.03;
		const at = (k: number, swell: number): Point => [cx + s * (r + swell), from - len * k, cz + c * (r + swell)];
		p.add(frond([at(0, -0.1), at(0.25, 0.06), at(0.5, 0.11), at(0.72, 0.09), at(1, 0.03)], [w * 0.7, w * 1.6, w * 0.7, w * 1.6, 0], [c, 0, -s], [s, 0, c]), {
			color: i % 3 ? RIVER.willowLight : 0xb4cc62,
			top: RIVER.willow,
			tint: 0.12,
		});
	}
}

/** A single weeping willow. `height` is the top of the crown. */
export function willow({ height = 4.2, crown = 1.6, seed = 1, burnt = false }: { height?: number; crown?: number; seed?: number; burnt?: boolean } = {}): Group {
	const p = parts(seed, burnt);
	addWillow(p, 0, 0, height, crown, seed, burnt, 26);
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
			addWillow(p, x, z, h * (1.15 + p.rng.next() * 0.3), crown * (0.9 + p.rng.next() * 0.2), seed + i * 7 + j * 13, burnt, nx * nz > 3 ? 16 : 22);
		}
	}
	return wrap('kit:willows', p);
}

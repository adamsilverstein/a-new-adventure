import { Rng } from '@core/rng';
import { type BufferGeometry, type Group, OctahedronGeometry } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { leaf } from './buildings/shapes';
import { addStone, hewn, soup } from './carve';
import { hoop, turned } from './joinery';
import { limb } from './foliage';
import { Parts, shape } from './parts';
import { piece } from './piece';

/** What marks a doorway: indoor torches, path stones, and what a changed room spills over its threshold. */

type V3 = [number, number, number];
const TAU = Math.PI * 2;

/** An iron-basket torch on a hewn post wedged with stones, its coals at 1.5 m. The flame is `torchFlame`. */
export function torch({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	p.add(tapered([[0, 0, 0], [0.012, 0.5, 0.008], [-0.008, 1, 0], [0, 1.44, 0]], 0.082, 0.054, 3, 6), { color: PALETTE.timberDark, top: 0x9a663c, tint: 0.14 });
	// A leather grip, and iron where the basket is fixed.
	p.add(hoop(0.064, 0.92, 0.17, 0.01, 6), { color: 0x4a2a1c, top: 0x7a4a30 });
	p.add(hoop(0.06, 1.36, 0.07, 0.014, 6), { color: PALETTE.iron, tint: 0.1 });
	p.add(turned([[0.05, 1.42], [0.125, 1.47], [0.13, 1.5]], 6), { color: 0x2c2828, top: PALETTE.iron });
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * TAU;
		const on = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
		p.add(tapered([on(0.12, 1.46), on(0.158, 1.6), on(0.185, 1.72)], 0.016, 0.009, 2, 3), { color: 0x2c2828, top: 0x6a6466 });
	}
	p.add(hoop(0.16, 1.6, 0.028, 0.008, 8), { color: PALETTE.iron, tint: 0.1 });
	for (let i = 0; i < 3; i++) {
		const a = i * 2.1;
		p.add(shape('torch:coal', () => new OctahedronGeometry(0.055, 0)), { color: PALETTE.ember, top: 0xffb850, at: [Math.sin(a) * 0.07, 1.5, Math.cos(a) * 0.07], rot: [a, a, 0] });
	}
	for (let i = 0; i < 4; i++) {
		const a = ((i + rng.next() * 0.3) / 4) * TAU;
		addStone(p, hewn(rng, { w: 0.17, d: 0.13, h: 0.1 + rng.next() * 0.05, sides: 4, shoulders: 1, chips: 0 }), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12], rot: [0, a, 0] });
	}
	return piece('kit:torch', p);
}

/** The torch's flame, tongues of it round a tall one. Near white, to multiply the caller's colour, so it can go colour-safe. */
export function torchFlame(): BufferGeometry {
	return shape('torch:flame', () => {
		const p = new Parts(1);
		for (const [x, z, tall, wide, bend] of [[0, 0, 0.52, 0.155, 0.035], [0.1, 0.05, 0.33, 0.085, 0.05], [-0.1, 0.05, 0.38, 0.09, -0.045], [0, -0.1, 0.32, 0.08, 0.03]] as const) {
			p.add(tapered([[x * 0.7, 0, z * 0.7], [x + bend, tall * 0.35, z], [x - bend * 0.4, tall * 0.7, z], [x + bend * 0.7, tall, z]], wide, 0.004, 4, 6), { color: 0xffffff, top: 0xf0f0f0, tint: 0.03 });
		}
		return p.build('flame').geometry;
	});
}

/** A worn path stone `r` across from its middle, standing 3 cm proud. */
export function pathStone(r: number, seed: number): BufferGeometry {
	const p = new Parts(seed);
	addStone(p, hewn(p.rng, { w: r * 1.94, d: r * 1.94, h: 0.034, sides: 8, square: 0, taper: 0.08, shoulders: 0, slant: 0.01, chip: 0.16, chips: 0.8 }), { color: 0xffffff });
	return p.build('path-stone').geometry;
}

/** Vines hanging down a doorway at each `x`, in leaf. Greys, like the flame. */
export function vines(at: readonly number[], top: number, foot: number, seed = 1): BufferGeometry {
	const p = new Parts(seed);
	const { rng } = p;
	for (const x of at) {
		const drop = top - foot;
		const line = Array.from({ length: 6 }, (_, i): V3 => [x + x * 0.3 * (i / 5 - 0.5) * -1 + (rng.next() - 0.5) * 0.12, top - (drop * i) / 5, 0.03 + (rng.next() - 0.5) * 0.07]);
		p.add(tapered(line, 0.05, 0.016, 10, 5), { color: 0x8a8a8a, top: 0xb0b0b0, tint: 0.14 });
		// A thinner shoot winding round it.
		p.add(tapered(line.map(([lx, y, z], i): V3 => [lx + Math.sin(i * 1.9) * 0.07, y, z + Math.cos(i * 1.9) * 0.06]), 0.02, 0.008, 10, 4), { color: 0x9a9a9a, top: 0xffffff, tint: 0.14 });
		for (let i = 0; i < 13; i++) {
			const t = (i + rng.next() * 0.8) / 13;
			const k = Math.min(4, Math.floor(t * 5));
			const f = t * 5 - k;
			const [a, b] = [line[k]!, line[k + 1]!];
			const side = rng.next() < 0.5 ? 1 : -1;
			const s = 0.15 + rng.next() * 0.14;
			p.add(leaf(), { color: 0xb8b8b8, top: 0xffffff, tint: 0.2, at: [a[0] + (b[0] - a[0]) * f + side * 0.03, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + 0.05], rot: [-0.45, side * 0.4, side * (0.2 + rng.next() * 0.9)], scale: [s, s, s] });
		}
	}
	return p.build('vines').geometry;
}

/** Low tongues of silt at each [x, z, half-width, half-depth], rippled where the water drained off them. */
export function siltBanks(at: readonly (readonly [number, number, number, number])[], high: number, seed = 1): BufferGeometry {
	const rng = new Rng(seed);
	const tris: number[] = [];
	const spokes = 18;
	const rings = [1, 0.86, 0.72, 0.58, 0.44, 0.3, 0.15, 0];
	at.forEach(([x, z, rx, rz], n) => {
		const ragged = Array.from({ length: spokes }, (_, i) => 0.84 + 0.1 * Math.sin((i / spokes) * TAU * 3 + n * 2) + rng.next() * 0.08);
		// Each lies a little higher than the last, so overlapping ones never share a plane.
		const lift = 0.004 + n * 0.004;
		const spot = (k: number, j: number): V3 => {
			const i = k % spokes;
			const a = (i / spokes) * TAU;
			const f = rings[j]!;
			const [px, pz] = [Math.sin(a) * rx * f * ragged[i]!, Math.cos(a) * rz * f * ragged[i]!];
			// Ripples run across the doorway, the way the water left.
			const mound = high * Math.min(1, (1 - f * f) * 1.5) * (0.7 + 0.3 * Math.sin((pz * 1.2 + px * 0.18) * 26 + n));
			return [x + px, lift + mound, z + pz];
		};
		for (let j = 0; j + 1 < rings.length; j++) {
			for (let k = 0; k < spokes; k++) {
				const [a, b, c, d] = [spot(k, j), spot(k + 1, j), spot(k + 1, j + 1), spot(k, j + 1)];
				tris.push(...a, ...b, ...c);
				if (j + 2 < rings.length) tris.push(...a, ...c, ...d);
			}
		}
	});
	const g = soup(tris);
	g.computeVertexNormals();
	return g;
}

/** A scorch mark flat on the floor, about `r` in radius, ragged where it burned out. */
export function scorchMark(r: number, seed = 1): BufferGeometry {
	const rng = new Rng(seed);
	const tris: number[] = [];
	const points = 40;
	const rim = Array.from({ length: points }, (_, i) => {
		const a = ((i + (rng.next() - 0.5) * 0.5) / points) * TAU;
		// Lobes where the fire spread, with a tongue licking out here and there.
		const out = r * (0.93 + 0.07 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 7) + rng.next() * 0.06 + (i % 7 === 3 ? 0.13 : 0));
		return [Math.sin(a) * out, 0, Math.cos(a) * out];
	});
	rim.forEach((q, i) => tris.push(0, 0, 0, ...q, ...rim[(i + 1) % points]!));
	const g = soup(tris);
	g.computeVertexNormals();
	return g;
}

/** Charred sticks and live embers, one at each [x, z]. */
export function cinders({ at, seed = 1 }: { at: readonly (readonly [number, number])[]; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	at.forEach(([x, z], i) => {
		const turn = rng.next() * TAU;
		p.add(limb([[-0.2, 0.03, 0], [0, 0.05, 0.03], [0.22, 0.025, -0.02]], 0.04, 0.012), { color: 0x120e0c, top: 0x4a4038, at: [x, 0, z], rot: [0, turn, 0], tint: 0.12 });
		p.add(limb([[0, 0.05, 0.03], [0.1, 0.09, 0.12]], 0.024, 0.004), { color: 0x120e0c, top: 0x4a4038, at: [x, 0, z], rot: [0, turn, 0] });
		const s = 0.05 + rng.next() * 0.025;
		addStone(p, hewn(rng, { w: s * 1.5, d: s, h: s, sides: 5, shoulders: 2, chips: 0 }), { color: i % 2 ? 0x2a2420 : PALETTE.ember, top: i % 2 ? 0x7c766e : 0xffc060, at: [x + Math.sin(turn) * 0.13, 0.016, z + Math.cos(turn) * 0.13] });
	});
	return piece('kit:cinders', p);
}

import { type Group, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { addCracks, addLichen, addMossCap, addStone, addTuft, hewn, Stone } from './carve';
import type { Area, Footprint } from './nature';
import { charred, Parts } from './parts';
import { piece } from './piece';

const FOREST_TOP = 0x98987c;

/** A Parts that draws charred when `burnt`. */
const parts = (seed: number, burnt = false): Parts => {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	return p;
};

/** One boulder of a rock or a pile. `fine` ones get the moss, cracks and lichen. */
function addRock(p: Parts, x: number, z: number, w: number, d: number, h: number, area: Area, { fine = true, y = 0 } = {}): Stone {
	const forest = area === 'forest';
	if (fine) {
		// A slab split off it, leaning against the front.
		const side = p.rng.next() < 0.5 ? -1 : 1;
		const slab = hewn(p.rng, { w: w * 0.5, d: d * 0.44, h: h * 0.56, sides: 6, shoulders: 3, shoulder: 0.76, slant: 0.4, chips: 0.5, chip: 0.06 });
		addStone(p, slab, { color: PALETTE.stoneDark, top: forest ? FOREST_TOP : PALETTE.stone, at: [x + side * w * 0.25, y, z + d * 0.27] });
		w *= 0.92;
		d *= 0.86;
		z -= d * 0.07;
	}
	const s = hewn(p.rng, { w, d, h, sides: fine ? 7 : 6, shoulders: fine ? 5 : 3, shoulder: 0.76, slant: 0.24, chips: fine ? 0.75 : 0.35 });
	const at: [number, number, number] = [x, y, z];
	addStone(p, s, { color: PALETTE.stoneDark, top: forest ? FOREST_TOP : PALETTE.stone, at });
	if (!fine) return s;
	const size = Math.min(w, d);
	addCracks(p, s, 1, { at, width: Math.min(0.035, size * 0.035) });
	addLichen(p, s, 3, size * 0.06, { at });
	if (forest) addMossCap(p, s, { x: -w * 0.1, z: -d * 0.1, rx: w * 0.36, rz: d * 0.33, thick: Math.min(0.04, h * 0.07), drop: h * 0.3, at });
	return s;
}

/** Small stones broken off and lying round the foot of a w x d piece, some with grass against them. */
function addLitter(p: Parts, w: number, d: number, count: number, size: number, area: Area, grass = 0.5): void {
	const turn = p.rng.next() * Math.PI * 2;
	for (let i = 0; i < count; i++) {
		const a = turn + ((i + p.rng.next() * 0.6) / count) * Math.PI * 2;
		const s = size * (0.6 + p.rng.next() * 0.7);
		const x = Math.sin(a) * (w / 2 + s * 0.1);
		const z = Math.cos(a) * (d / 2 + s * 0.1);
		// Turned, so its flat sides never lie along the big stone's.
		addStone(p, hewn(p.rng, { w: s * 1.2, d: s, h: s * 0.65, sides: 5, shoulders: 2, chips: 0 }), { color: PALETTE.stoneDark, top: area === 'forest' ? FOREST_TOP : PALETTE.stone, at: [x, 0, z], rot: [0, a + 0.4, 0] });
		if (p.rng.next() < grass) addTuft(p, x + Math.cos(a) * s, z - Math.sin(a) * s, Math.min(0.24, size * 1.3), 3);
	}
}

/** A weathered boulder, sized to its footprint, with bits broken off round it. Mossy on top in the forest. */
export function rock({ w, d, h, seed = 1 }: Footprint, area: Area = 'forest'): Group {
	const p = parts(seed);
	addRock(p, 0, 0, w, d, h, area);
	addLitter(p, w * 0.92, d * 0.92, 3, Math.min(w, d) * 0.2, area);
	return piece('kit:rock', p);
}

/** Low rubble or a cairn of stones filling a footprint (`rubble` blocks). */
export function rockPile({ w, d, h, seed = 1, burnt = false }: Footprint, area: Area = 'forest'): Group {
	const p = parts(seed, burnt);
	const short = Math.min(w, d);
	const along = w >= d;
	const long = Math.max(w, d);
	// Long, low walls take more stones, so none is stretched into a beam.
	const n = Math.max(1, Math.min(6, Math.round((w * d) / 0.35)), Math.min(13, Math.round(long / (short * 1.6))));
	const grass = burnt ? 0 : 0.5;
	// Burnt rock keeps its cracks but has no moss left to draw.
	const cover: Area = burnt ? 'village' : area;
	if (h >= short * 0.74 && short < 1.2 && long < short * 1.6) {
		// Nearly as tall as it is wide, and no longer than a stone is: a cairn, stones stacked by hand and none too straight.
		const tiers = 3;
		let y = 0;
		for (let i = 0; i < tiers; i++) {
			const k = [1, 0.8, 0.52][i]!;
			const tall = h * [0.42, 0.34, 0.3][i]!;
			const s = hewn(p.rng, { w: w * k, d: d * k, h: tall, square: 0.3, taper: 0.1, shoulders: 3, shoulder: 0.84, slant: 0.1, chip: 0.07 });
			const at: [number, number, number] = [(p.rng.next() - 0.5) * w * 0.12 * i, y, (p.rng.next() - 0.5) * d * 0.12 * i];
			addStone(p, s, { color: i === 1 ? 0x625a54 : PALETTE.stoneDark, top: cover === 'forest' ? FOREST_TOP : PALETTE.stone, at });
			if (i === 0) addCracks(p, s, 1, { at });
			if (i < 2) addLichen(p, s, 3, short * 0.05, { at });
			if (i === tiers - 1 && cover === 'forest') addMossCap(p, s, { rx: w * k * 0.36, rz: d * k * 0.36, thick: 0.03, drop: tall * 0.5, at });
			y += tall * 0.92;
		}
		addLitter(p, w * 0.95, d * 0.95, 3, short * 0.24, cover, grass);
		return piece('kit:rock-pile', p);
	}
	if (n === 1) {
		addRock(p, 0, 0, w, d, h, cover);
		addLitter(p, w * 0.92, d * 0.92, 3, short * 0.24, cover, grass);
		return piece('kit:rock-pile', p);
	}
	// Boulders shoulder to shoulder down the long side, big ones among small.
	const rows = short > 1.2 && n > 3 ? 2 : 1;
	const cols = Math.ceil(n / rows);
	for (let i = 0; i < n; i++) {
		const col = Math.floor(i / rows);
		const big = i % 3 === 0;
		const span = long / cols;
		const t = -long / 2 + (col + 0.5) * span + (p.rng.next() - 0.5) * span * 0.15;
		const o = rows === 1 ? (p.rng.next() - 0.5) * short * 0.2 : ((i % rows) - 0.5) * short * 0.5 + (p.rng.next() - 0.5) * short * 0.1;
		const l = span * (big ? 1.22 : 0.8 + p.rng.next() * 0.2);
		const s = (short / rows) * (big ? 1.1 : 0.66 + p.rng.next() * 0.2);
		addRock(p, along ? t : o, along ? o : t, along ? l : s, along ? s : l, h * (big ? 1 : 0.45 + p.rng.next() * 0.35), cover, { fine: big || n <= 2 });
	}
	addLitter(p, w * 0.95, d * 0.95, Math.min(6, n + 1), Math.min(0.3, short * 0.24), cover, grass);
	return piece('kit:rock-pile', p);
}

/** Loose stones at given spots ([x, y, z, size] each), in one mesh: spilled rubble, thrown masonry. */
export function stones({ at, colour = PALETTE.stoneDark, seed = 1 }: { at: readonly (readonly [number, number, number, number])[]; colour?: number; seed?: number }): Group {
	const p = new Parts(seed);
	for (const [x, y, z, size] of at) {
		const s = hewn(p.rng, { w: size * 1.2, d: size * 1.1, h: size * 0.8, sides: 6, square: 0.5, shoulders: 3, slant: 0.3, chip: 0.07, chips: 0.6 });
		const spot: [number, number, number] = [x, y - size * 0.4, z];
		addStone(p, s, { color: colour, top: PALETTE.stone, at: spot, rot: [0.12, x, 0.1] });
		addCracks(p, s, 1, { at: spot, rot: [0.12, x, 0.1], width: size * 0.05 });
	}
	return piece('kit:stones', p);
}

/** A standing stone, mossy on top (forest `pillar` blocks). Its front stays near-flat, since the waystones carry a rune there. */
export function standingStone({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const hw = w * 0.45;
	const hd = d * 0.43;
	const s = new Stone([-hw, -0.05, -hd], [hw, h, hd]);
	const lean = () => 0.02 + rng.next() * 0.07;
	for (const [x, z, reach] of [[1, 0, hw], [-1, 0, hw], [0, -1, hd]] as const) s.cut(new Vector3(x + z * (rng.next() - 0.5) * 0.3, lean(), z + x * (rng.next() - 0.5) * 0.3), reach + h * 0.02);
	// Corners split off, each down its own line.
	for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
		const n = new Vector3(x * (0.6 + rng.next() * 0.5), 0.04 + rng.next() * 0.09, z * (0.6 + rng.next() * 0.5));
		s.cut(n, (Math.abs(n.x) * hw + Math.abs(n.z) * hd) * (0.84 + rng.next() * 0.1) + n.y * h * 0.4);
	}
	// A broken crown: one long slanting break and a smaller one back across it.
	const side = rng.next() < 0.5 ? 1 : -1;
	s.cut(new Vector3(side * 0.55, 1, 0.15), h * 0.93);
	s.cut(new Vector3(-side * 0.9, 0.8, 0.1 + rng.next() * 0.3), h * 0.8 + hw * 0.25);
	s.cut(new Vector3(side * (0.2 + rng.next() * 0.3), 0.8, -0.6), h * 0.78);
	s.chip(rng, Math.min(w, d) * 0.045, 0.85);
	const rot: [number, number, number] = [0, (rng.next() - 0.5) * 0.16, 0];
	addStone(p, s, { color: PALETTE.stoneDark, top: 0xa49a88, rot });
	addCracks(p, s, 2, { rot, width: 0.034 });
	addLichen(p, s, 9, Math.min(w, d) * 0.07, { rot });
	// A flake sheared off one side, lying against its foot: low, since it reaches past the collider.
	const flake = hewn(rng, { w: w * 0.34, d: d * 0.62, h: Math.min(0.42, h * (0.3 + rng.next() * 0.14)), sides: 5, square: 0.7, taper: 0.05, shoulders: 2, shoulder: 0.8, slant: 0.5, chips: 0.6 });
	addStone(p, flake, { color: PALETTE.stoneDark, top: 0x958c7c, at: [-side * w * 0.55, 0, d * 0.06], rot: [0, 0.2, side * 0.1] });
	const peak = -side * w * 0.1;
	addMossCap(p, s, { x: peak, rx: w * 0.42, rz: d * 0.42, thick: 0.045, drop: h * 0.16, rot });
	// Moss climbing the foot, packing stones and grass.
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + rng.next();
		const x = Math.sin(a) * w * 0.52;
		const z = Math.cos(a) * d * 0.52;
		const r = 0.13 + rng.next() * 0.09;
		addStone(p, hewn(rng, { w: r * 2.2, d: r * 1.8, h: r * 1.4, sides: 5, shoulders: 3, chips: 0.2 }), { color: PALETTE.stoneDark, top: i % 2 ? PALETTE.moss : FOREST_TOP, at: [x, 0, z] });
		addTuft(p, x + Math.cos(a) * r * 1.4, z - Math.sin(a) * r * 1.4, 0.26, 4);
	}
	return piece('kit:standing-stone', p);
}

/** A mossy rock outcrop filling a footprint (forest `wall` blocks): blocks of one split ledge, stepping down to the front. */
export function outcrop({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const long = Math.max(w, d);
	const short = Math.min(w, d);
	const groups = Math.max(1, Math.min(3, Math.round(long / short / 1.4)));
	const span = long / groups;
	for (let g = 0; g < groups; g++) {
		const mid = -long / 2 + (g + 0.5) * span;
		const flip = rng.next() < 0.5 ? -1 : 1;
		// [along, across, length, depth, height] as fractions; the tall one stands at the back.
		for (const [t, o, l, k, tall] of [
			[-0.16, -0.12, 0.68, 0.76, 1],
			[0.27, -0.14, 0.5, 0.7, 0.7],
			[-0.27, 0.25, 0.48, 0.5, 0.52],
			[0.18, 0.27, 0.6, 0.46, 0.34],
		] as const) {
			const a = mid + flip * t * span;
			const bw = l * span * 1.05;
			const bd = k * short;
			const bh = h * tall * (0.95 + rng.next() * 0.1);
			const box = along ? { w: bw, d: bd } : { w: bd, d: bw };
			const s = hewn(rng, { ...box, h: bh, sides: 6, square: 0.65, taper: 0.12, shoulders: 4, shoulder: 0.84, slant: 0.12, chip: 0.045, chips: groups > 1 ? 0.5 : 0.8 });
			const at: [number, number, number] = along ? [a, 0, o * short] : [o * short, 0, a];
			addStone(p, s, { color: PALETTE.stoneDark, top: 0x9f9a86, at });
			addCracks(p, s, tall > 0.4 ? 2 : 1, { at, width: 0.045 });
			addLichen(p, s, 6, 0.09, { at });
			addMossCap(p, s, { x: -box.w * 0.06, z: -box.d * 0.04, rx: box.w * 0.4, rz: box.d * 0.38, thick: 0.06, drop: bh * 0.22, spokes: 13, at });
		}
	}
	addLitter(p, w, d, 4 + groups * 2, 0.34, 'forest', 1);
	return piece('kit:outcrop', p);
}

/** Pebbles and reeds round a water block, so the stream has banks. */
export function banks({ w, d, seed = 1 }: { w: number; d: number; seed?: number }): Group {
	const p = new Parts(seed);
	const per = (len: number) => Math.max(2, Math.round(len / 0.7));
	const edge = (x0: number, z0: number, x1: number, z1: number, count: number) => {
		for (let i = 0; i < count; i++) {
			const t = (i + p.rng.next()) / count;
			const x = x0 + (x1 - x0) * t;
			const z = z0 + (z1 - z0) * t;
			const pick = p.rng.next();
			if (pick < 0.65) {
				const s = 0.18 + p.rng.next() ** 2 * 0.34;
				const turn = p.rng.next() * Math.PI;
				// Water-worn: rounder than broken rock, and mossy where it stays wet.
				addStone(p, hewn(p.rng, { w: s * 1.3, d: s, h: s * 0.55, sides: 6, shoulders: 4, shoulder: 0.86, slant: 0.06, chips: 0 }), { color: 0x7d746a, top: pick < 0.15 ? 0x8a9a5a : 0xc8bcae, at: [x, 0, z], rot: [0, turn, 0] });
			} else {
				addTuft(p, x, z, 0.62, 4);
			}
		}
	};
	edge(-w / 2, -d / 2, w / 2, -d / 2, per(w));
	edge(-w / 2, d / 2, w / 2, d / 2, per(w));
	edge(-w / 2, -d / 2, -w / 2, d / 2, per(d));
	edge(w / 2, -d / 2, w / 2, d / 2, per(d));
	return piece('kit:banks', p);
}

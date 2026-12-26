import { Euler, type Group, IcosahedronGeometry, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { beam, block, board, jig, pick } from './buildings/shapes';
import { cuts, MORTAR, STONES } from './buildings/masonry';
import { tapered } from '../creatures/shapes';
import { addCracks, addLichen, addMossCap, addStone, addTuft, hewn, soup, Stone } from './carve';
import { addClump, tuftShape } from './foliage';
import type { Footprint } from './nature';
import { charred, lumpy, Parts, shape } from './parts';
import { piece } from './piece';

type V3 = [number, number, number];

const TURN = new Euler();

/**
 * What is left of things people built or stood up, and stone the river has worked on. Each stands in for a
 * `rubble` or `pillar` block and fills the same footprint; block-names.ts says which block is which.
 */

const TILES = [PALETTE.roof, 0xa84a2c, 0x8f3c26];
const MOSSY = 0x98987c;

function parts(seed: number, burnt = false): Parts {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	return p;
}

/** Lay things out along the longer side: `t` along it, `o` across. */
const lay = (w: number, d: number) => {
	const along = w >= d;
	return {
		long: Math.max(w, d),
		short: Math.min(w, d),
		put: (t: number, y: number, o: number): V3 => (along ? [t, y, o] : [o, y, t]),
		box: (l: number, s: number): [number, number] => (along ? [l, s] : [s, l]),
	};
};

/** Grass and chips round the foot of a piece. */
function skirt(p: Parts, w: number, d: number, count: number, grass = true): void {
	const turn = p.rng.next() * 6.28;
	for (let i = 0; i < count; i++) {
		const a = turn + (i / count) * Math.PI * 2 + jig(p.rng, 0.3);
		const [x, z] = [Math.sin(a) * w * 0.5, Math.cos(a) * d * 0.5];
		if (grass && i % 2) addTuft(p, x, z, 0.2 + p.rng.next() * 0.08, 4);
		else p.add(block(p.rng, 0.13, 0.08, 0.1, 0.02), { color: pick(p.rng, STONES), at: [x, 0, z], rot: [0, a, 0] });
	}
}

/** The bottom of a house wall after a fire: courses of dressed stone, their top broken away in steps, a corner still standing. */
export function ruinWall({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const { long, short, put, box } = lay(w, d);
	const course = h / 4;
	const corner = rng.next() < 0.5 ? -1 : 1;
	const [f1, f2] = [rng.next() * 6, rng.next() * 6];
	/** How many courses still stand at `t`: all four at the corner, one or two where it was breached. */
	const standing = (t: number) => {
		const near = (t * corner) / long + 0.5;
		return Math.round(1.2 + 2.9 * near ** 2 + 0.9 * Math.sin(t * 1.7 + f1) + 0.4 * Math.sin(t * 3.9 + f2));
	};
	for (let row = 0; row < 4; row++) {
		for (const [a, b] of cuts(rng, -long / 2, long, 0.62, row % 2 === 1, 0.16)) {
			const t = (a + b) / 2;
			const up = Math.min(4, Math.max(1, standing(t)));
			if (row >= up) continue;
			const top = row === up - 1;
			const [bw, bd] = box(b - a - 0.025, short - 0.02 - rng.next() * 0.05);
			// A course's last stones have shifted: turned a little, never past the footprint.
			p.add(block(rng, bw, course - 0.012, bd, 0.04), { color: pick(rng, STONES), top: top ? 0xbcae9c : undefined, at: put(t, row * course, 0), rot: [0, top ? jig(rng, 0.06) : 0, 0] });
			if (top && row < 3 && !burnt && rng.next() < 0.4) addTuft(p, ...ground(put(t, 0, jig(rng, short * 0.2))), 0.16, 4, undefined, undefined, (row + 1) * course - 0.02);
		}
	}
	p.add(block(rng, ...flat(box(long - 0.08, short - 0.1), course * 0.94), 0.01), { color: MORTAR, at: [0, 0, 0] });
	// Stones that fell, and a rafter's end still leaning where it burned through.
	for (let i = 0; i < Math.round(long * 1.1); i++) {
		const t = jig(rng, long * 0.46);
		const s = 0.2 + rng.next() * 0.12;
		p.add(block(rng, s * 1.4, s * 0.7, s, 0.035), { color: pick(rng, STONES), top: 0xb0a490, at: put(t, -0.01, (i % 2 ? 1 : -1) * (short / 2 + 0.12)), rot: [jig(rng, 0.12), rng.next() * 3, jig(rng, 0.12)] });
	}
	if (long > 3.5) p.add(beam(rng, 0.13, 1.2, 0.13), { color: PALETTE.timberDark, top: 0x2a1c14, at: put(-corner * long * 0.18, h * 0.5, short * 0.3), rot: w >= d ? [-0.35, 0, 1.05] : [1.05, 0, 0.35] });
	return piece('kit:ruin-wall', p);
}
const ground = ([x, , z]: V3): [number, number] => [x, z];
const flat = ([w, d]: [number, number], h: number): [number, number, number] => [w, h, d];

/** Part of a building that came down: dressed stones tumbled over each other, a lump of wall still held by its mortar, a snapped rafter and roof tiles. */
export function debris({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const roofed = rng.next() < 0.6;
	const side = rng.next() < 0.5 ? -1 : 1;
	// The lump: two courses and a half, lying tilted.
	const lump: V3 = [side * w * 0.18, h * 0.08, -d * 0.12];
	const tilt: V3 = [0.16, side * 0.5, side * 0.2];
	const lw = w * 0.52;
	const ld = d * 0.42;
	p.add(block(rng, lw * 0.94, h * 0.76, ld * 0.92, 0.02), { color: MORTAR, at: lump, rot: tilt });
	const turned = new Vector3();
	for (let row = 0; row < 2; row++) for (const [a, b] of cuts(rng, -lw / 2, lw, lw / 2, row === 1, 0.2)) {
		turned.set((a + b) / 2, row * h * 0.4, 0).applyEuler(EULER(tilt));
		p.add(block(rng, b - a - 0.02, h * 0.385, ld, 0.04), { color: pick(rng, STONES), top: 0xb8ab98, at: [lump[0] + turned.x, lump[1] + turned.y, lump[2] + turned.z], rot: tilt });
	}
	const n = 7;
	const turn = rng.next() * 6.28;
	for (let i = 0; i < n; i++) {
		const a = turn + (i / n) * Math.PI * 2 + jig(rng, 0.25);
		const s = Math.min(w, d) * (0.17 + rng.next() * 0.12);
		p.add(block(rng, s * 1.35, s * 0.75, s, 0.035), { color: pick(rng, STONES), top: 0xb8ab98, at: [Math.sin(a) * w * 0.36, i % 3 === 0 ? h * 0.28 : 0, Math.cos(a) * d * 0.36], rot: [jig(rng, 0.3), rng.next() * 3, jig(rng, 0.3)] });
	}
	p.add(beam(rng, w * 0.92, 0.1, 0.11), { color: PALETTE.timberDark, top: PALETTE.timber, at: [-side * w * 0.04, h * 0.55, d * 0.2], rot: [0.1, side * 0.35, -side * 0.3] });
	if (roofed) for (let i = 0; i < 6; i++) p.add(board(rng, 0.24, 0.03, 0.17, 0.02), { color: pick(rng, TILES), top: 0xc86a44, at: [jig(rng, w * 0.42), 0.03 + (i % 3) * h * 0.2, d * (0.2 + rng.next() * 0.24)], rot: [0.25 + jig(rng, 0.3), rng.next() * 3, jig(rng, 0.4)] });
	return piece('kit:debris', p);
}

/** Earth dug out and thrown up in a heap, with the stones and roots that came with it. */
export function spoil({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	// Clods heaped up: big ones in the middle, small ones that rolled down to the edge.
	const heap = (r: number) => h * 0.92 * Math.max(0, 1 - r) ** 0.8;
	const n = 34;
	for (let i = 0; i < n; i++) {
		const r = Math.sqrt((i + 0.5) / n) * 0.96;
		const a = i * 2.39996 + jig(rng, 0.4);
		const size = Math.min(w, d) * (0.25 - r * 0.15) * (0.8 + rng.next() * 0.4);
		const stone = i % 9 === 5;
		p.add(lumpy(new IcosahedronGeometry(size, 0), 0.3, seed + i), {
			color: stone ? PALETTE.stoneDark : pick(rng, [0x3c281a, 0x4a3222, 0x54391f]),
			top: stone ? 0xa89c8a : pick(rng, [0x7a5636, 0x8a6442, 0x6a4a2e]),
			tint: 0.16,
			at: [Math.sin(a) * r * w * 0.46, Math.max(size * 0.25, heap(r) - size * 0.55), Math.cos(a) * r * d * 0.46],
			rot: [rng.next() * 3, rng.next() * 3, 0],
			scale: [1.15, 0.85, 1],
		});
	}
	if (!burnt) for (const a of [0.6, 2.9, 4.8]) addTuft(p, Math.sin(a) * w * 0.48, Math.cos(a) * d * 0.48, 0.2, 4);
	return piece('kit:spoil', p);
}

/** A standing stone that didn't: flat on its side and snapped across, a broken stub, or slabs somebody stacked. */
export function fallenStone({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const { long, short, put, box } = lay(w, d);
	const look = { color: PALETTE.stoneDark, top: 0xa49a88 };
	if (h >= 0.65) {
		// Stacked slabs, each a bit askew.
		let y = 0;
		for (let i = 0; i < 4; i++) {
			const k = 1 - i * 0.13;
			const tall = h * [0.3, 0.26, 0.24, 0.2][i]!;
			const s = hewn(rng, { w: w * k, d: d * k, h: tall, sides: 6, square: 0.7, taper: 0.05, shoulders: 2, shoulder: 0.9, slant: 0.02, chip: 0.05 });
			const at: V3 = [jig(rng, w * 0.05), y, jig(rng, d * 0.05)];
			const rot: V3 = [0, jig(rng, 0.22), 0];
			addStone(p, s, { ...look, color: i % 2 ? 0x625a54 : PALETTE.stoneDark, at, rot });
			if (i === 3) addMossCap(p, s, { rx: w * 0.24, rz: d * 0.24, thick: 0.03, drop: tall * 0.6, at, rot });
			y += tall * 0.96;
		}
	} else if (long > short * 1.3) {
		// Lying down: the shaft in two lengths with a gap where it broke, the pointed end last.
		const flip = rng.next() < 0.5 ? -1 : 1;
		const parted = 0.56 + rng.next() * 0.08;
		const gap = 0.07;
		for (const [from, to, tip] of [[-0.5, parted - 0.5, false], [parted - 0.5, 0.5, true]] as const) {
			const len = (to - from) * long - gap / 2;
			const [sw, sd] = box(len, short * (tip ? 0.8 : 0.94));
			const s = new Stone([-sw / 2, -0.04, -sd / 2], [sw / 2, h * (tip ? 0.86 : 1), sd / 2]);
			const end = (dir: number, slope: number, up: number, keep: number) => s.cut(new Vector3(...put(dir, up, slope)), (len / 2) * keep);
			end(flip, 0.25, tip ? 0.5 : 0.12, tip ? 0.92 : 1);
			if (tip) end(flip, -0.8, 0.2, 0.96);
			end(-flip, -0.2, 0.18, 0.99);
			for (const o of [-1, 1]) s.cut(new Vector3(...put(jig(rng, 0.1), 0.55, o)), short * 0.42 + h * 0.3);
			s.chip(rng, 0.035, 0.8);
			const at = put(flip * (((from + to) / 2) * long + (tip ? gap / 4 : -gap / 4)), 0, tip ? jig(rng, short * 0.08) : 0);
			const rot: V3 = [0, tip ? jig(rng, 0.16) : 0, 0];
			addStone(p, s, { ...look, at, rot });
			addCracks(p, s, 1, { at, rot });
			addLichen(p, s, 4, 0.05, { at, rot });
			if (!burnt) addMossCap(p, s, { x: tip ? 0 : -sw * 0.1, rx: sw * 0.3, rz: sd * 0.34, thick: 0.035, drop: h * 0.4, at, rot });
		}
	} else {
		// A stub, its break rising to one splintered edge, the rest of it in pieces round the foot.
		const s = new Stone([-w * 0.42, -0.04, -d * 0.4], [w * 0.42, h, d * 0.4]);
		const side = rng.next() < 0.5 ? -1 : 1;
		s.cut(new Vector3(side * 0.5, 1, 0.2), h * 0.72);
		s.cut(new Vector3(-side * 1.2, 1, 0.5), h * 0.95);
		for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) s.cut(new Vector3(x, 0.08, z * (0.7 + rng.next() * 0.4)), (w + d) * 0.31);
		s.chip(rng, 0.035, 0.85);
		addStone(p, s, look);
		addCracks(p, s, 2, { width: 0.028 });
		addLichen(p, s, 5, 0.05);
		if (!burnt) addMossCap(p, s, { x: -side * w * 0.14, z: -d * 0.1, rx: w * 0.24, rz: d * 0.24, thick: 0.035, drop: h * 0.4 });
		for (const [x, z, k] of [[side * 0.4, 0.42, 0.42], [-side * 0.44, 0.34, 0.26], [side * 0.46, -0.2, 0.24]] as const) addStone(p, hewn(rng, { w: w * k * 1.2, d: d * k, h: h * k * 0.9, sides: 5, square: 0.6, shoulders: 2 }), { ...look, at: [x * w, 0, z * d], rot: [0, rng.next() * 3, 0] });
	}
	skirt(p, w, d, 6, !burnt);
	return piece('kit:fallen-stone', p);
}

/** A low kerb stone beside a processional path: moss in its worn top, a ring cut round it, or a split. No two in a row sit alike. */
export function marker({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const kind = Math.floor(rng.next() * 3);
	const round = kind === 0;
	const rot: V3 = [0, jig(rng, 0.3), 0];
	const s = hewn(rng, { w: w * 0.98, d: d * 0.98, h, sides: round ? 10 : 6, square: round ? 0 : 0.85, taper: 0.1, shoulders: 4, shoulder: 0.94, slant: 0.03, chip: 0.04 });
	if (kind === 2) {
		// Split by frost: two halves a finger apart, one sunk.
		for (const side of [-1, 1]) {
			const half = new Stone([side < 0 ? -w / 2 : 0.025, -0.03, -d * 0.46], [side < 0 ? -0.025 : w / 2, h * (side < 0 ? 1 : 0.76), d * 0.46]).cut(new Vector3(side, 0.9, 0.3), w * 0.33 + h * 0.62).chip(rng, 0.03, 0.8);
			addStone(p, half, { color: PALETTE.stoneDark, top: side < 0 ? 0xb0a492 : MOSSY, rot });
			addCracks(p, half, 1, { rot });
		}
	} else {
		addStone(p, s, { color: PALETTE.stoneDark, top: 0xb0a492, rot });
		addLichen(p, s, 5, 0.04, { rot });
		const y = s.topAt(0, 0);
		const ring = (r: number, thick: number, color: number, lift: number) => {
			for (let i = 0; i < 9; i++) {
				const a = (i / 9) * Math.PI * 2;
				p.add(block(rng, r * 0.62, 0.018, thick, 0.004), { color, tint: 0.05, at: [Math.sin(a) * r, y + lift, Math.cos(a) * r], rot: [0, a, 0] });
			}
		};
		if (!round) {
			ring(w * 0.25, 0.03, 0x4a433d, -0.004);
			ring(w * 0.12, 0.03, 0x4a433d, -0.004);
		} else if (!burnt) {
			// Moss in its worn hollow. Anything ringed or bright here looks like a button to step on.
			addMossCap(p, s, { x: w * 0.08, z: d * 0.05, rx: w * 0.24, rz: d * 0.2, thick: 0.04, drop: h * 0.4, rot });
		}
		if (!burnt) addMossCap(p, s, { x: -w * 0.3, z: -d * 0.28, rx: w * 0.15, rz: d * 0.16, thick: 0.025, drop: h * 0.7, rot });
	}
	skirt(p, w * 1.02, d * 1.02, 4, !burnt);
	return piece('kit:marker', p);
}

/** River stones: rounded and pale, dark up to where the water wets them, the big one flat enough for a heron. */
export function bankStones({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const { long, short, put, box } = lay(w, d);
	const smooth = (l: number, s: number, tall: number, at: V3, colour: number) => {
		const [sw, sd] = box(l, s);
		const stone = hewn(rng, { w: sw, d: sd, h: tall, sides: 9, square: 0, taper: 0.34, shoulders: 7, shoulder: 0.9, slant: 0.05, chips: 0 });
		// One stone drawn as a dark wet foot and a dry top: the same shape, a hair larger, cut off low down.
		addStone(p, stone, { color: 0x5c5e5a, top: colour, at, tint: 0.05 });
		const wet = hewn(rng, { w: sw * 1.03, d: sd * 1.03, h: tall * 0.3, sides: 9, square: 0, taper: 0.2, shoulders: 0, slant: 0, chips: 0 });
		addStone(p, wet, { color: 0x3c4038, top: 0x565c4a, at, tint: 0.05 });
		return stone;
	};
	const count = Math.max(1, Math.round(long / (short * 0.9)));
	const big = Math.floor(rng.next() * count);
	for (let i = 0; i < count; i++) {
		const step = long / count;
		const t = -long / 2 + (i + 0.5) * step;
		const main = i === big;
		const at = put(t, 0, main ? 0 : jig(rng, short * 0.08));
		const s = smooth(step * (main ? 1.12 : 0.94), short * (main ? 0.98 : 0.8), h * (main ? 1 : 0.5 + rng.next() * 0.25), at, pick(rng, [0xaaa598, 0x9a9c96, 0xb0a48e]));
		// A band of paler stone running through it.
		if (main) addLichen(p, s, 3, 0.05, { at, color: 0xe6e0d0 });
	}
	for (let i = 0; i < 5; i++) {
		const a = i * 1.26 + rng.next() * 0.6;
		const r = short * (0.13 + rng.next() * 0.08);
		p.add(lumpy(new IcosahedronGeometry(r, 1), 0.1, seed + i), { color: 0x5e625a, top: pick(rng, [0xd2cab8, 0xa8a8a0, 0xc09a7a]), at: [Math.sin(a) * w * 0.5, r * 0.25, Math.cos(a) * d * 0.5], scale: [1.2, 0.6, 1], rot: [0, a, 0] });
	}
	if (!burnt) for (const a of [0.8, 3.6]) addTuft(p, Math.sin(a + rng.next()) * w * 0.5, Math.cos(a + rng.next()) * d * 0.48, 0.34, 5);
	return piece('kit:bank-stones', p);
}

/** A high river bank: a face of cut earth, turf folded over its lip, stones and roots showing. It faces +z, and long ones roll a little. */
export function earthBank({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const k = Math.min(1, d / 1.4);
	const cols = Math.max(3, Math.round(w / 0.55));
	const [f1, f2] = [rng.next() * 6, rng.next() * 6];
	const roll = (t: number) => h * (0.93 + 0.05 * Math.sin(t * 0.9 + f1) + 0.02 * Math.sin(t * 2.3 + f2));
	// One slice through it, from the foot of the face up over the turf to the back.
	const slice = (i: number): V3[] => {
		const edge = i === 0 || i === cols;
		const t = -w / 2 + ((i + (edge ? 0 : jig(rng, 0.25))) / cols) * w;
		const top = roll(t);
		const front = d / 2;
		// The lip wanders back from the foot, where the bank slumped.
		const slump = k * (0.2 + 0.2 * Math.sin(t * 1.3 + f2) + 0.1 * Math.sin(t * 3.1 + f1));
		const out = (by: number) => front - k * (by + rng.next() * 0.1) - slump * Math.min(1, by * 4 + 0.35);
		return [[t, -0.02, front], [t, top * 0.34, out(0.02)], [t, top * 0.68, out(0.14)], [t, top * 0.83, out(0.24)], [t, top * (0.76 + rng.next() * 0.06), out(0.02)], [t, top * 0.94, out(0)], [t, top, front - k * 0.36 - slump], [t, top * 1.01, 0], [t, top * 0.95, -front], [t, -0.02, -front]];
	};
	const slices = Array.from({ length: cols + 1 }, (_, i) => slice(i));
	const bands = [[0x4a3222, 0x5c4029], [0x5c4029, 0x7a5836], [0x3a281a, 0x5a4029], [0x2c2014, 0x34401c], [0x2c451c, 0x38541f], [0x33501f, 0x3c5a22], [0x33501f, 0x3c5a22], [0x33501f, 0x2c451c], [0x4a3222, 0x5c4029]] as const;
	bands.forEach(([color, top], j) => {
		const tris: number[] = [];
		for (let i = 0; i < cols; i++) {
			const [a, b, c, e] = [slices[i]![j]!, slices[i + 1]![j]!, slices[i + 1]![j + 1]!, slices[i]![j + 1]!];
			if ((i + j) % 2) tris.push(...a, ...b, ...c, ...a, ...c, ...e);
			else tris.push(...a, ...b, ...e, ...b, ...c, ...e);
		}
		p.add(soup(tris), { color, top, tint: 0.13 });
	});
	// The two ends, cut straight down.
	for (const [s, dir] of [[slices[0]!, -1], [slices[cols]!, 1]] as const) {
		const tris: number[] = [];
		const mid: V3 = [s[0]![0], h * 0.3, 0];
		for (let j = 0; j < s.length - 1; j++) tris.push(...mid, ...(dir > 0 ? [...s[j]!, ...s[j + 1]!] : [...s[j + 1]!, ...s[j]!]));
		p.add(soup(tris), { color: 0x4a3222, top: 0x7a5836, tint: 0.1 });
	}
	const spots = Math.round(w * 1.1);
	for (let i = 0; i < spots; i++) {
		const t = -w / 2 + 0.25 + ((i + rng.next() * 0.7) / spots) * (w - 0.5);
		const top = roll(t);
		if (i % 2) {
			const s = 0.16 + rng.next() * 0.2;
			addStone(p, hewn(rng, { w: s * 1.5, d: s, h: s, sides: 7, square: 0.2, shoulders: 4, chips: 0.2 }), { color: 0x5a5048, top: 0xa49a88, at: [t, i % 4 === 1 ? 0 : top * (0.2 + rng.next() * 0.25), d / 2 - k * (i % 4 === 1 ? 0.02 : 0.1)] });
		} else {
			const fall = top * (0.24 + rng.next() * 0.2);
			const sway = jig(rng, 0.2);
			const z = d / 2 - k * 0.1;
			p.add(tapered([[t, top * 0.82, z - 0.06], [t + sway * 0.4, top * 0.74, z + 0.05], [t + sway, top * 0.8 - fall, z + 0.02]], 0.03, 0.008, 3, 4), { color: 0x4a3420, top: 0x8a6444 });
		}
		if (burnt) continue;
		addTuft(p, t, d / 2 - k * (0.1 + rng.next() * 0.2), 0.2 + rng.next() * 0.12, 5, undefined, undefined, top * 0.95);
		if (i % 3 === 0) addTuft(p, t, d / 2 + 0.05, 0.3, 4);
	}
	// Scrub and long grass over the top: bare turf up there looks like more floor to walk on.
	if (!burnt && d > 1) {
		const bushes = Math.round(w * 1.3);
		for (let i = 0; i < bushes; i++) {
			const r = 0.4 + rng.next() * 0.28;
			const t = Math.max(r - w / 2, Math.min(w / 2 - r, -w / 2 + ((i + 0.2 + rng.next() * 0.6) / bushes) * w));
			const z = i % 2 ? -d * 0.3 : d * 0.02;
			const tall = 0.42 + rng.next() * 0.3;
			addClump(p, [t, roll(t) * 0.95 + tall * 0.42, z], { size: [r, tall * 0.6, r * 0.85], core: 0x234a22, low: PALETTE.leafDark, high: i % 3 ? 0x55772c : 0x6f7a30, leaves: 14 });
		}
		for (let i = 0; i < Math.round(w * d * 1.2); i++) {
			const t = jig(rng, w * 0.48);
			const tall = 1.1 + rng.next() * 1.2;
			const k = i % 4;
			p.add(shape(`bank:tuft:${k}`, () => tuftShape(5, k)), { color: i % 3 ? PALETTE.leafDark : 0x5a6a26, top: i % 3 ? 0x6a8a34 : 0x98984a, at: [t, roll(t) * 0.96, -d * 0.42 + rng.next() * d * 0.7], rot: [0, rng.next() * 6.28, 0], scale: [tall, tall, tall] });
		}
	}
	return piece('kit:earth-bank', p);
}

/**
 * The stump of a bridge's parapet: broken stones still upright on a mossy footing, leaning apart, with one fallen at
 * their foot. Nothing on it is flat or pale, since it can stand in shallows, where a flat top looks like a stepping stone.
 */
export function parapetStub({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const { long, short, put, box } = lay(w, d);
	const foot = hewn(rng, { w: w * 1.02, d: d * 1.02, h: h * 0.42, sides: 6, square: 0.9, taper: 0.12, shoulders: 5, shoulder: 0.9, slant: 0.08 });
	addStone(p, foot, { color: 0x4a453c, top: 0x66684c });
	const side = rng.next() < 0.5 ? -1 : 1;
	// A tall stone and a shorter one, broken across at a steep slant.
	for (const [t, wide, tall, lean] of [[side * 0.2, 0.52, 1.4, 0.1], [-side * 0.27, 0.4, 0.95, 0.26]] as const) {
		const [sw, sd] = box(long * wide, short * 0.72);
		const [bx, bz] = [sw / 2, sd / 2];
		const high = h * tall;
		const [cx, cz] = box(Math.sign(t) * -0.9, jig(rng, 0.5));
		const [ex, ez] = box(Math.sign(t) * 0.8, jig(rng, 0.8));
		const stone = new Stone([-bx, 0, -bz], [bx, high, bz])
			.cut(new Vector3(cx, 1, cz), high * 0.66)
			.cut(new Vector3(ex, 1, ez), high * 0.78)
			.chip(rng, 0.03, 0.8);
		// Leaning away from its neighbour, and a little off square.
		const tilt = -Math.sign(t) * (lean + rng.next() * 0.08);
		const o = { at: put(t * long, h * 0.1, jig(rng, short * 0.06)), rot: (w >= d ? [jig(rng, 0.08), jig(rng, 0.2), tilt] : [-tilt, jig(rng, 0.2), jig(rng, 0.08)]) as V3 };
		addStone(p, stone, { color: 0x6a6055, top: 0x968b78, ...o });
		if (!burnt) addMossCap(p, stone, { x: -cx * bx * 0.1, z: -cz * bz * 0.1, rx: bx * 0.8, rz: bz * 0.85, thick: 0.03, drop: h * 0.5, ...o });
	}
	const fallen = hewn(rng, { w: long * 0.36, d: short * 0.36, h: h * 0.5, sides: 6, square: 0.6, slant: 0.5 });
	addStone(p, fallen, { color: 0x5e564b, top: 0x857b68, at: put(-side * long * 0.3, -0.01, short * 0.42), rot: [0.35, side * 0.7, 0.3] });
	skirt(p, w, d, 5, !burnt);
	return piece('kit:parapet-stub', p);
}

/** A broken edge of paving: flags heaved up at a slant over what gave way under them. */
export function brokenFlags({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = parts(seed, burnt);
	const { rng } = p;
	const { long, short, put, box } = lay(w, d);
	const s = hewn(rng, { w: w * 0.92, d: d * 0.86, h: h * 0.55, sides: 8, square: 0.6, taper: 0.4, shoulders: 3, chips: 0 });
	addStone(p, s, { color: 0x4a3a2c, top: 0x6e5840 });
	for (const [a, b] of cuts(rng, -long / 2, long, 0.46, false, 0.2)) {
		const [bw, bd] = box(b - a - 0.02, short * (0.74 + rng.next() * 0.16));
		const up = jig(rng, 0.5);
		const over = 0.08 + rng.next() * 0.22;
		p.add(block(rng, bw, 0.1, bd, 0.025), { color: pick(rng, STONES), top: pick(rng, [0xa89c8a, 0x968a78, 0x9a8c74]), at: put((a + b) / 2, h * (0.26 + rng.next() * 0.16), 0), rot: w >= d ? [over, jig(rng, 0.25), up * 0.5] : [up * 0.5, jig(rng, 0.25), over] });
	}
	for (let i = 0; i < 4; i++) p.add(block(rng, 0.16, 0.09, 0.12, 0.025), { color: pick(rng, STONES), at: put(jig(rng, long * 0.46), 0, (i % 2 ? 1 : -1) * short * 0.5), rot: [0, rng.next() * 3, 0] });
	if (!burnt) for (const t of [-0.4, 0.1, 0.46]) addTuft(p, ...ground(put(t * long, 0, short * 0.42)), 0.2, 4);
	return piece('kit:broken-flags', p);
}

const MENHIRS = ['blade', 'cleft', 'capped', 'banded'] as const;

/**
 * A standing stone of its own shape: a thin blade with a slanting tip, one split down the middle, a squat one with a
 * boulder balanced on it, or a broad one with rings cut round it. `standingStone` is the plain one, which carries runes.
 */
export function menhir({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const kind = pick(rng, MENHIRS);
	const side = rng.next() < 0.5 ? -1 : 1;
	const look = { color: PALETTE.stoneDark, top: 0xa49a88 };
	const rough = (s: Stone, reach: number) => {
		for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) s.cut(new Vector3(x * (0.6 + rng.next() * 0.5), 0.05 + rng.next() * 0.06, z * (0.6 + rng.next() * 0.5)), reach);
		return s.chip(rng, Math.min(w, d) * 0.04, 0.85);
	};
	const dress = (s: Stone, moss: { x?: number; rx: number; rz: number }, cracks = 2) => {
		addStone(p, s, look);
		addCracks(p, s, cracks, { width: 0.032 });
		addLichen(p, s, 7, Math.min(w, d) * 0.07);
		addMossCap(p, s, { thick: 0.045, drop: h * 0.12, ...moss });
	};
	if (kind === 'blade') {
		const s = new Stone([-w * 0.46, -0.05, -d * 0.27], [w * 0.46, h * 1.1, d * 0.27]);
		s.cut(new Vector3(side * 1.1, 1, 0), (h * 0.95) / Math.hypot(1.1, 1));
		for (const x of [-1, 1]) s.cut(new Vector3(x, 0.03, 0), w * 0.46 + 0.02);
		dress(rough(s, w * 0.52), { x: -side * w * 0.2, rx: w * 0.2, rz: d * 0.24 });
	} else if (kind === 'cleft') {
		// The tall half reaches past the middle, and dark rock closes the back of the split. The camera looks for things
		// hiding the heir down a line through their middle, and a gap there would leave the stone solid in front of them.
		const split = -side * w * 0.12;
		for (const x of [-1, 1]) {
			const tall = h * (x === side ? 1.04 : 0.9);
			const inner = split + x * 0.03;
			const s = new Stone([x < 0 ? -w * 0.48 : inner, -0.05, -d * 0.42], [x < 0 ? inner : w * 0.48, tall, d * 0.42]);
			// The halves lean apart, so the split widens upwards.
			s.cut(new Vector3(-x, 0.03, 0), -x * split - 0.025);
			s.cut(new Vector3(x, 0.015, 0.1), w * 0.49);
			s.cut(new Vector3(x * 0.8, 1, 0.2), (tall + w * 0.08) / Math.hypot(0.8, 1, 0.2));
			s.chip(rng, 0.035, 0.85);
			dress(s, { x: split + x * w * 0.2, rx: w * 0.14, rz: d * 0.28 }, 1);
		}
		addStone(p, new Stone([split - 0.09, -0.05, -d * 0.36], [split + 0.09, h * 0.84, -d * 0.02]), { color: 0x2e2924, top: 0x4a433b });
	} else if (kind === 'capped') {
		const neck = h * 0.7;
		const s = new Stone([-w * 0.45, -0.05, -d * 0.43], [w * 0.45, neck, d * 0.43]);
		for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) s.cut(new Vector3(x, 0.045, z), (x ? w : d) * 0.44 + 0.02);
		addStone(p, rough(s, w * 0.52), look);
		addCracks(p, s, 2, { width: 0.032 });
		addLichen(p, s, 6, 0.05);
		const cap = hewn(rng, { w: w * 1.16, d: d * 1.08, h: h * 0.27, sides: 8, square: 0.2, taper: -0.06, shoulders: 5, shoulder: 0.88, slant: 0.06 });
		const at: V3 = [side * w * 0.04, neck - 0.03, 0];
		const rot: V3 = [0, 0.3, side * 0.05];
		addStone(p, cap, { color: 0x625a54, top: 0xb0a48e, at, rot });
		addMossCap(p, cap, { rx: w * 0.42, rz: d * 0.4, thick: 0.05, drop: h * 0.1, at, rot });
	} else {
		const s = new Stone([-w * 0.48, -0.05, -d * 0.36], [w * 0.48, h, d * 0.36]);
		for (const x of [-1, 1]) s.cut(new Vector3(x * 0.75, 1, 0), (h + (x === side ? 0 : w * 0.16)) / Math.hypot(0.75, 1));
		dress(rough(s, w * 0.54), { rx: w * 0.34, rz: d * 0.3 });
		// Rings within rings, pecked into the face the camera sees.
		for (const [r, n] of [[0.1, 7], [0.19, 10], [0.28, 13]] as const) for (let i = 0; i < n; i++) {
			const a = (i / n) * Math.PI * 2;
			if (r > 0.2 && Math.sin(a) * side > 0.8) continue;
			p.add(new IcosahedronGeometry(0.03, 0), { color: 0x38322d, tint: 0.05, at: [Math.sin(a) * r * w * 1.1, h * 0.56 + Math.cos(a) * r * w * 1.1, d * 0.36], scale: [1.25, 1.25, 0.3], rot: [0, 0, -a] });
		}
	}
	for (let i = 0; i < 5; i++) {
		const a = i * 1.26 + rng.next() * 0.6;
		const [x, z] = [Math.sin(a) * w * 0.52, Math.cos(a) * d * 0.52];
		if (i % 2) addStone(p, hewn(rng, { w: 0.28, d: 0.22, h: 0.17, sides: 5, shoulders: 3, chips: 0.2 }), { color: PALETTE.stoneDark, top: i % 3 ? PALETTE.moss : MOSSY, at: [x, 0, z] });
		addTuft(p, x * 1.08, z * 1.08, 0.26, 4);
	}
	return piece('kit:menhir', p);
}

const EULER = ([x, y, z]: V3) => TURN.set(x, y, z, 'YXZ');

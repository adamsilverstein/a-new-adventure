import type { Rng } from '@core/rng';
import { BoxGeometry, CylinderGeometry, type Group, LatheGeometry, SphereGeometry, Vector2 } from 'three';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { lumpy, Parts } from '../parts';
import { beam, block, type Face, ivy, jig, on, pick, pillow, Soup, type V3, wrap } from './shapes';

/** Fieldstone, warm to cool, and the shadowed mortar between. */
export const STONES = [PALETTE.stone, 0xa89c90, 0xb0a08c, 0x8a8078, 0xa3937f, 0x93897c];
export const MORTAR = 0x4f4740;
const CAP_TOP = 0xc8bcae;

/** The furthest a wall stone stands proud of its wall, metres. Neighbours never overlap, so none share a plane (#442). */
export const STONE_PROUD = 0.055;

/** Cut `length` into about `size` pieces, each a little off, as [start, end] pairs from `from`. */
export function cuts(rng: Rng, from: number, length: number, size: number, shift = false, rough = 0.22): [number, number][] {
	const n = Math.max(1, Math.round(length / size));
	const step = length / n;
	const at = [0];
	for (let i = 1; i < n + (shift ? 1 : 0); i++) at.push((i - (shift ? 0.5 : 0) + jig(rng, rough)) * step);
	at.push(length);
	return at.slice(1).map((b, i) => [from + at[i]!, from + b]);
}

export interface Courses {
	/** Across the face, and up it. */
	t0: number;
	t1: number;
	y0: number;
	y1: number;
	/** A stone's usual height and length. */
	course?: number;
	stone?: number;
	proud?: number;
	colours?: readonly number[];
	/** Skip a stone here: where a door or window goes. */
	skip?: (t0: number, t1: number, y0: number, y1: number) => boolean;
}

/** Coursed stone on a face: rows of worn stones, joints staggered row to row, over whatever mortar is behind. */
export function courses(p: Parts, f: Face, { t0, t1, y0, y1, course = 0.42, stone = 0.75, proud = STONE_PROUD, colours = STONES, skip }: Courses): void {
	const { rng } = p;
	const joint = 0.028;
	cuts(rng, y0, y1 - y0, course, false, 0.14).forEach(([a, b], row) => {
		for (const [l, r] of cuts(rng, t0, t1 - t0, stone, row % 2 === 1)) {
			if (skip?.(l, r, a, b)) continue;
			const c = pick(rng, colours);
			on(p, f, pillow(rng, r - l - joint, b - a - joint, proud * (0.55 + rng.next() * 0.45), 0.05), { color: c, tint: 0.09, at: [(l + r) / 2, (a + b) / 2, 0] });
		}
	});
}

/** Moss lying on a stone's top: a cushion with smaller ones budding off it. */
export function moss(p: Parts, at: V3, r: number): void {
	for (let i = 0; i < 3; i++) {
		const q = r * [0.62, 0.42, 0.3][i]!;
		const a = i * 2.3 + at[0] * 5;
		p.add(lumpy(new SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.15, i + 5), { color: 0x45692c, top: 0x7da644, tint: 0.12, at: [at[0] + (i ? Math.sin(a) * r * 0.7 : 0), at[1], at[2] + (i ? Math.cos(a) * r * 0.5 : 0)], scale: [q, q * 0.5, q * 0.85] });
	}
}

/**
 * A stone wall segment filling a footprint: coursed fieldstone over dark mortar, a row of worn capstones
 * with moss in places, and ivy down tall walls. Village boundary walls, low walls and thin `wall` blocks.
 * `bare` leaves off the stones on the side facing away from a room, which nobody sees.
 */
export function stoneWall({ w, d, h, seed = 1, bare }: Footprint & { bare?: 'east' | 'west' }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const thick = along ? d : w;
	const half = len / 2;
	// A bare side sits back a little, off the plane of the wall it meets at the corner.
	const setBack = along || !bare ? 0 : bare === 'east' ? -0.015 : 0.015;
	p.add(new BoxGeometry(w - Math.abs(setBack), h, d), { color: MORTAR, top: 0x6a6058, at: [setBack / 2, h / 2, 0], tint: 0.03 });

	const front: Face = { yaw: along ? 0 : Math.PI / 2, out: thick / 2 };
	const back: Face = { yaw: front.yaw + Math.PI, out: thick / 2 };
	// The camera never turns, so a long wall across the screen never shows its far side. A short piece may be set down at any angle.
	const both = !along || len < 2.5;
	const row = { t0: -half, t1: half, y0: 0, y1: h, course: h > 1 ? 0.46 : 0.3, stone: h > 1 ? 0.82 : 0.7 };
	// Along the room's sides `front` faces east.
	if (along || bare !== 'east') courses(p, front, row);
	if (both && (along || bare !== 'west')) courses(p, back, row);
	// The ends: the +z one, and both on a wall across the screen, are seen where a wall stops short.
	const ends: Face[] = [{ yaw: front.yaw + Math.PI / 2, out: half }, { yaw: front.yaw - Math.PI / 2, out: half }];
	for (const [i, e] of ends.entries()) {
		if (!along && i === 0 && len >= 2.5) continue;
		courses(p, e, { ...row, t0: -thick / 2, t1: thick / 2, stone: 0.6 });
	}

	// Capstones, each settled its own way.
	for (const [a, b] of cuts(rng, -half, len, 0.95, false, 0.16)) {
		const t = (a + b) / 2;
		const s = b - a - 0.035;
		const deep = thick + 0.13 + jig(rng, 0.025);
		const y = h - 0.025 - rng.next() * 0.02;
		p.add(block(rng, along ? s : deep, 0.17 + rng.next() * 0.025, along ? deep : s, 0.05), {
			color: pick(rng, STONES),
			top: pick(rng, [CAP_TOP, 0xbcae9c, 0xb4aa9e]),
			at: along ? [t, y, 0] : [0, y, t],
			rot: [jig(rng, 0.02), jig(rng, 0.03), jig(rng, 0.02)],
		});
		if (rng.next() < 0.16) moss(p, along ? [t, h + 0.13, jig(rng, 0.1)] : [jig(rng, 0.1), h + 0.13, t], 0.16 + rng.next() * 0.12);
	}

	if (h > 1.2) {
		const n = Math.round(len / 3.2);
		for (let i = 0; i < n; i++) {
			const t = -half + ((i + 0.5 + jig(rng, 0.3)) * len) / n;
			const wide = Math.min(0.9 + rng.next() * 0.8, len * 0.6);
			ivy(p, bare === 'east' || (both && !bare && rng.next() < 0.5) ? back : front, { t, y: h - 0.02, w: wide, h: Math.min(h * 0.5, 0.9 + rng.next() * 0.8), n: Math.round(wide * 26) });
		}
	}
	return wrap('kit:stone-wall', p);
}

type Shaft = (p: Parts, r: number, foot: number, top: number) => void;

const DRUMS = [PALETTE.stone, 0xa89c90, 0xa3988c];

/** Drums of fluted stone: grooves run up each, and the joints between them don't quite line up. */
const fluted: Shaft = (p, r, foot, top) => {
	const { rng } = p;
	const drums = Math.max(2, Math.round((top - foot) / 0.75));
	const flutes = 10;
	p.add(new CylinderGeometry(r * 0.64, r * 0.7, top - foot, 10, 1, true), { color: MORTAR, at: [0, (foot + top) / 2, 0] });
	for (let i = 0; i < drums; i++) {
		const step = (top - foot) / drums;
		const y0 = foot + i * step;
		const r0 = r * (0.8 - (0.09 * i) / drums);
		const s = new Soup();
		const ring = (y: number, k: number): V3[] => Array.from({ length: flutes * 2 }, (_, j) => {
			const a = (j / (flutes * 2)) * Math.PI * 2;
			const q = k * (j % 2 ? 0.9 : 1) + jig(rng, 0.008);
			return [Math.sin(a) * q, y, Math.cos(a) * q];
		});
		const rings = [ring(y0, r0 * 0.93), ring(y0 + 0.035, r0), ring(y0 + step - 0.035, r0 * 0.985), ring(y0 + step, r0 * 0.92)];
		for (let k = 0; k < 3; k++) for (let j = 0; j < flutes * 2; j++) {
			const n = (j + 1) % (flutes * 2);
			s.quad(rings[k]![j]!, rings[k]![n]!, rings[k + 1]![n]!, rings[k + 1]![j]!);
		}
		p.add(s.geometry(), { color: pick(rng, DRUMS), top: 0xb8ac9e, tint: 0.07, at: [jig(rng, 0.012), 0, jig(rng, 0.012)], rot: [0, jig(rng, 0.12), 0] });
	}
};

/** Ribs winding round it once on the way up. */
const twisted: Shaft = (p, r, foot, top) => {
	const { rng } = p;
	const steps = 12;
	const ribs = 6;
	const ring = (i: number): V3[] => Array.from({ length: ribs * 2 }, (_, j) => {
		const a = (j / (ribs * 2) + i / steps / 3) * Math.PI * 2;
		const q = r * (0.8 - (0.08 * i) / steps) * (j % 2 ? 0.84 : 1) + jig(rng, 0.006);
		return [Math.sin(a) * q, foot + ((top - foot) * i) / steps, Math.cos(a) * q];
	});
	const rings = Array.from({ length: steps + 1 }, (_, i) => ring(i));
	for (let j = 0; j < ribs * 2; j++) {
		const s = new Soup();
		const n = (j + 1) % (ribs * 2);
		for (let i = 0; i < steps; i++) s.quad(rings[i]![j]!, rings[i]![n]!, rings[i + 1]![n]!, rings[i + 1]![j]!);
		p.add(s.geometry(), { color: PALETTE.stone, top: 0xb8ac9e, tint: 0.08 });
	}
};

/** Four slim shafts round a core, held by two rings. */
const clustered: Shaft = (p, r, foot, top) => {
	const { rng } = p;
	const tall = top - foot;
	p.add(new CylinderGeometry(r * 0.5, r * 0.54, tall, 8, 1, true), { color: 0x7a7068, at: [0, foot + tall / 2, 0] });
	for (let i = 0; i < 4; i++) {
		const a = (i / 4 + 0.125) * Math.PI * 2;
		const at = (y: number): V3 => [Math.sin(a) * r * 0.56, y, Math.cos(a) * r * 0.56];
		for (const [y0, y1] of [[0, 0.36], [0.36, 0.7], [0.7, 1]] as const) p.add(new CylinderGeometry(r * 0.27, r * 0.29, tall * (y1 - y0), 8, 1, true), { color: pick(rng, DRUMS), top: 0xb8ac9e, tint: 0.07, at: at(foot + (tall * (y0 + y1)) / 2), rot: [0, jig(rng, 0.3), 0] });
	}
	for (const y of [0.36, 0.7]) p.add(new CylinderGeometry(r * 0.88, r * 0.9, 0.1, 12), { color: PALETTE.stoneDark, top: CAP_TOP, at: [0, foot + tall * y, 0] });
};

/** Plain drums, pale and dark by turns, every other one standing proud, with ivy up one side. */
const banded: Shaft = (p, r, foot, top) => {
	const { rng } = p;
	const n = 7;
	const step = (top - foot) / n;
	for (let i = 0; i < n; i++) {
		const q = r * ((i % 2 ? 0.74 : 0.84) - 0.008 * i);
		p.add(new CylinderGeometry(q * 0.985, q, step + 0.004, 12), { color: i % 2 ? PALETTE.stoneDark : pick(rng, DRUMS), top: i % 2 ? 0x8a8078 : CAP_TOP, tint: 0.07, at: [jig(rng, 0.01), foot + (i + 0.5) * step, jig(rng, 0.01)], rot: [0, jig(rng, 0.25), 0] });
	}
	ivy(p, { yaw: jig(rng, 0.7), out: r * 0.8 }, { t: 0, y: foot + (top - foot) * 0.62, w: r * 1.1, h: (top - foot) * 0.6, n: 26 });
};

const SHAFTS = [fluted, twisted, clustered, banded] as const;

/** A stone column on a stepped base, with a leafy capital (village `pillar` blocks). Its shaft is one of four kinds. */
export function column({ w, d, h, seed = 1, paired = false }: Footprint & { paired?: boolean }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const r = Math.min(w, d) / 2;
	const plinth = Math.min(0.24, h * 0.1);
	p.add(block(rng, w, plinth, d, 0.045), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [0, 0, 0] });
	const turned = (pts: [number, number][], seg: number) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);
	const foot = plinth + 0.2;
	p.add(turned([[r * 0.96, plinth - 0.01], [r * 0.99, plinth + 0.06], [r * 0.9, plinth + 0.12], [r * 0.82, plinth + 0.13], [r * 0.84, foot], [0, foot]], 14), { color: PALETTE.stone, top: CAP_TOP });

	// Drums of fluted stone: grooves run up each, and the joints between them don't quite line up.
	const abacus = Math.min(0.2, h * 0.08);
	const capital = Math.min(0.34, h * 0.14);
	const top = h - abacus - capital;
	// Those either side of a way through match.
	(paired ? fluted : SHAFTS[seed % SHAFTS.length]!)(p, r, foot, top);

	// Capital: a flared bell with a leaf curling out under each corner and side, under a square slab.
	p.add(turned([[r * 0.74, top - 0.03], [r * 0.8, top + 0.02], [r * 0.7, top + 0.05], [r * 0.74, top + capital * 0.6], [r * 0.95, h - abacus + 0.01]], 12), { color: PALETTE.stoneDark, top: PALETTE.stone });
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		const out = i % 2 ? 1.22 : 0.98;
		const s = new Soup();
		const l: V3 = [-0.13, 0, r * 0.7];
		const q: V3 = [0.13, 0, r * 0.7];
		const ml: V3 = [-0.14, capital * 0.6, r * 0.84];
		const mr: V3 = [0.14, capital * 0.6, r * 0.84];
		const mid: V3 = [0, capital * 0.55, r * 0.95];
		const tip: V3 = [0, capital * 0.82, r * out * 1.02];
		s.tri(l, q, mid).tri(l, mid, ml).tri(q, mr, mid).tri(ml, mid, tip).tri(mid, mr, tip).tri(mr, ml, tip);
		p.add(s.geometry(), { color: PALETTE.stone, top: 0xd2c6b6, at: [0, top + 0.04, 0], rot: [0, a, 0] });
	}
	p.add(block(rng, w, abacus, d, 0.04), { color: PALETTE.stone, top: CAP_TOP, at: [0, h - abacus, 0] });
	// A chip off the foot, and moss where the damp gathers.
	p.add(lumpy(new BoxGeometry(0.16, 0.1, 0.13), 0.2, seed), { color: 0xa89c90, at: [w * 0.42, 0.05, d * 0.5 + 0.05], rot: [0.2, 0.7, 0.1] });
	moss(p, [-w * 0.34, plinth - 0.01, d * 0.36], 0.17);
	return wrap('kit:column', p);
}

/** A stone step or plinth filling a footprint: worn flags on coursed blocks (altar steps, plinths). */
export function slab({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const flag = Math.min(0.12, h * 0.4);
	p.add(new BoxGeometry(w - 0.02, h - 0.035, d - 0.02), { color: MORTAR, at: [0, (h - 0.035) / 2, 0] });
	const y1 = h - flag;
	const face = { y0: 0, y1, course: Math.max(0.22, y1 / 2), stone: 0.66, proud: 0.035 };
	courses(p, { yaw: 0, out: d / 2 }, { ...face, t0: -w / 2, t1: w / 2 });
	for (const s of [-1, 1]) courses(p, { yaw: (s * Math.PI) / 2, out: w / 2 }, { ...face, t0: -d / 2, t1: d / 2 });
	// Flags across the top, their edges a little over the blocks below. The heir stands on these, so they lie level.
	const over = 0.035;
	cuts(rng, -d / 2 - over, d + over * 2, 0.68, false, 0.12).forEach(([a, b], row) => {
		for (const [l, r] of cuts(rng, -w / 2 - over, w + over * 2, 0.95, row % 2 === 1, 0.16)) {
			p.add(block(rng, r - l - 0.03, flag, b - a - 0.03, 0.03), { color: pick(rng, STONES), top: pick(rng, [CAP_TOP, 0xbcae9c, 0xc2b6a4]), at: [(l + r) / 2, h - flag - rng.next() * 0.008, (a + b) / 2] });
		}
	});
	moss(p, [w * 0.4, h - 0.01, -d * 0.36], 0.18);
	return wrap('kit:slab', p);
}

/** One squared timber from a to b, for frames: `size` across. */
export function strut(p: Parts, a: V3, b: V3, size: number, color: number, top = color): void {
	const dx = b[0] - a[0];
	const dy = b[1] - a[1];
	const dz = b[2] - a[2];
	const flat = Math.hypot(dx, dz);
	p.add(beam(p.rng, size, Math.hypot(flat, dy), size), { color, top, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [Math.atan2(flat, dy), Math.atan2(dx, dz), 0] });
}

/** The dark place in the cracked wall where a stone has already dropped out: across, up, width and height. */
const HOLE = [0.62, 2.05, 0.42, 0.26] as const;

/**
 * The breakable wall, 3 m by 2.5 by 0.6: paler, looser masonry than the wall either side, its top course
 * askew, stones working out of its faces and grit at its foot. world/ draws the cracks, which spread as it's hit.
 */
export function crackedWall({ loose, seed = 1 }: { /** Stones jutting from each face: across, up, width, height, turn. */ loose: readonly (readonly [number, number, number, number, number])[]; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const pale = [0xccc0b0, 0xd8cab4, 0xbfb2a2, 0xe0d2bc, 0xcdbda6];
	p.add(new BoxGeometry(3, 2.4, 0.6), { color: MORTAR, top: 0x857a70, at: [0, 1.2, 0], tint: 0.03 });
	const [hx, hy, hw, hh] = HOLE;
	const inHole = (t0: number, t1: number, y0: number, y1: number) => t0 < hx + hw / 2 && t1 > hx - hw / 2 && y0 < hy + hh / 2 && y1 > hy - hh / 2;
	for (const yaw of [0, Math.PI]) {
		const f: Face = { yaw, out: 0.3 };
		courses(p, f, { t0: -1.5, t1: 1.5, y0: 0, y1: 2.4, course: 0.36, stone: 0.62, proud: 0.045, colours: pale, skip: inHole });
		on(p, f, new BoxGeometry(hw, hh, 0.02), { color: 0x14100e, at: [hx, hy, 0.002] });
		for (const [x, y, w, h, rz] of loose) on(p, f, pillow(rng, w, h, 0.15, 0.03), { color: 0xe0d2bc, top: 0xeee2cc, at: [x, y, 0.01], rz });
	}
	for (const [a, b] of cuts(rng, -1.5, 3, 0.52, false, 0.2)) {
		if (rng.next() < 0.12) continue;
		p.add(block(rng, b - a - 0.05, 0.15 + rng.next() * 0.2, 0.52, 0.05), { color: pick(rng, pale), top: 0xe0d4c0, at: [(a + b) / 2, 2.36, jig(rng, 0.05)], rot: [0, jig(rng, 0.2), jig(rng, 0.2)] });
	}
	for (const [x, z] of [[-0.9, 0.6], [0.4, -0.65], [1.1, 0.6], [-0.2, 0.7], [0.6, 0.85]] as const) rubble(p, x, z, 0.32);
	return wrap('kit:cracked-wall', p);
}

/** A broken stone and its chips, lying on the ground. */
function rubble(p: Parts, x: number, z: number, s: number): void {
	const { rng } = p;
	p.add(lumpy(block(rng, s, s * 0.62, s * 0.8, 0.05), 0.12, Math.round(x * 100)), { color: pick(rng, STONES), top: 0xb8ac9e, at: [x, -0.01, z], rot: [jig(rng, 0.15), rng.next() * 3, jig(rng, 0.15)] });
	for (let i = 0; i < 2; i++) p.add(block(rng, s * 0.3, s * 0.2, s * 0.26, 0.02), { color: pick(rng, STONES), at: [x + jig(rng, s), 0, z + jig(rng, s)], rot: [0, rng.next() * 3, 0] });
}

/** What's left of the cracked wall once it's down: stumps of masonry either side and stones to step round. */
export function wallRemains({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	for (const [x, z, s] of [[-1.3, 0.2, 0.42], [1.25, -0.1, 0.5], [-0.4, 0.7, 0.26], [0.6, -0.8, 0.3], [-1.05, -0.35, 0.3], [1.3, 0.4, 0.26]] as const) rubble(p, x, z, s);
	return wrap('kit:wall-remains', p);
}

/** The slab that seals a door, `w` by `h` and 0.4 thick, its face at z = 0.2: one dressed stone in a carved border. world/ sets the rune on it. */
export function sealSlab({ w, h, seed = 1 }: { w: number; h: number; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	p.add(block(rng, w, h, 0.38, 0.06), { color: 0x5c544f, top: PALETTE.stone, at: [0, 0, 0] });
	const edge = 0.17;
	for (const yaw of [0, Math.PI]) {
		const f: Face = { yaw, out: 0.185 };
		for (const s of [-1, 1]) {
			for (const [a, b] of cuts(rng, 0.04, h - 0.1, 0.55, false, 0.12)) on(p, f, pillow(rng, edge, b - a - 0.02, 0.05, 0.02), { color: pick(rng, [PALETTE.stoneDark, 0x7a7069, PALETTE.stone]), at: [s * (w / 2 - edge / 2 - 0.03), (a + b) / 2, 0] });
		}
		for (const y of [0.04 + edge / 2, h - 0.06 - edge / 2]) {
			for (const [a, b] of cuts(rng, -w / 2 + edge + 0.04, w - edge * 2 - 0.08, 0.5, false, 0.12)) on(p, f, pillow(rng, b - a - 0.02, edge, 0.05, 0.02), { color: pick(rng, [PALETTE.stoneDark, 0x7a7069, PALETTE.stone]), at: [(a + b) / 2, y, 0] });
		}
	}
	moss(p, [-w * 0.3, h - 0.01, 0], 0.16);
	return wrap('kit:seal-slab', p);
}

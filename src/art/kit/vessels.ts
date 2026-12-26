import { CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, TorusGeometry } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addTuft } from './carve';
import { addClump, limb } from './foliage';
import { board, convex, hoop, outOfTrue, shade, turned } from './joinery';
import type { Habitat } from './nature';
import { lumpy, type Parts, shape } from './parts';
import { mix, type Region } from './trees';

/**
 * More shapes of the things the heir breaks, and what they hold. Each fills about the same solid as
 * the plain one, since they share its collider: what changes is the outline above and inside it.
 */

type V3 = [number, number, number];

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;

/** Clays by region: warm in the village, darker in the woods, grey salt-glaze by the river. One warm one everywhere, so a pot always reads as a pot. */
const CLAYS: Record<Region, readonly number[]> = {
	village: [0xc4683c, 0xb85c3a, 0xd89858, 0xc87848],
	forest: [0xa8583a, 0x8c6a3c, 0xc4683c, 0x7a5a48],
	river: [0x8c9694, 0xb06a48, 0xa8a48c, 0x6e8088],
};

const PAINTS = [0x3d5f8a, 0xf0e4c8, 0x4c7a2c, 0x8a2f3a] as const;

/** A colour gone grey and green with the weather, more so far from the village. */
export const aged = (hex: number, wild: number): number => mix(hex, 0x74785c, Math.min(1, wild) * 0.34);

/** A pot's clay for its region. */
export const clayFor = (seed: number, { region = 'village', wild = 0 }: Habitat): number => aged(CLAYS[region][(seed >>> 3) % 4]!, wild * 0.7);

/** Grass and a little ivy grown up round something nobody has moved in years. `reach` is its half-width. */
export function overgrow(p: Parts, reach: number, wild: number): void {
	const tufts = Math.round(wild * 4 + p.rng.next() * wild);
	const turn = p.rng.next() * TAU;
	for (let i = 0; i < tufts; i++) {
		const a = turn + (i / Math.max(1, tufts)) * TAU;
		addTuft(p, Math.sin(a) * reach, Math.cos(a) * reach * 0.94, 0.2 + p.rng.next() * 0.1, 3);
	}
	if (p.rng.next() < wild * 0.6) addClump(p, [Math.sin(turn) * reach * 0.72, 0.09, Math.cos(turn) * reach * 0.72], { size: [reach * 0.34, 0.13, reach * 0.34], core: 0x2c4a22, low: 0x3e6a30, high: 0x86ac46, leaves: 9 });
}

/** A heap of round things filling a mouth `r` across at `y`: what the region grows. */
function produce(p: Parts, region: Region, r: number, y: number, count: number, square = false): void {
	const looks: Record<Region, readonly (readonly [number, number])[]> = {
		// Beets and cabbages: anything golden here reads as dropped coins.
		village: [[0x7a2036, 0xc84a60], [0x4e7e30, 0xa4cc68]],
		forest: [[0xb89468, 0xecd4a4], [0x9a5a34, 0xd8925a]],
		river: [[0x9a2418, 0xf0583a], [0x7a8a2c, 0xc4cc58]],
	};
	const ball = shape('vessels:round', () => lumpy(new IcosahedronGeometry(1, 0), 0.12, 8));
	for (let i = 0; i < count; i++) {
		// A spiral out from the middle, heaped highest there.
		const f = Math.sqrt((i + 0.3) / count);
		const a = i * 2.4;
		const k = square ? 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) : 1;
		const s = r * (0.3 + p.rng.next() * 0.08);
		const [color, top] = looks[region][i % 3 ? 0 : 1]!;
		p.add(ball, { color, top, tint: 0.08, at: [Math.sin(a) * f * (r - s * 0.7) * k, y + (1 - f) * r * 0.42, Math.cos(a) * f * (r - s * 0.7) * k], scale: [s, s * 0.86, s], rot: [0, a, 0] });
	}
}

/** A painted band with a zigzag round it, `r` out at `y`: the mark every pot worth breaking has. */
function zigzag(p: Parts, r: number, y: number, h: number, paint: number, mark: number, sides: number, seed: number, wobble: number): void {
	p.add(turned([[r - 0.01, y - h / 2 - 0.008], [r, y - h / 2], [r, y + h / 2], [r - 0.01, y + h / 2 + 0.008]], sides, wobble, seed), { color: paint, tint: 0.03 });
	for (let i = 0; i < sides; i++) {
		const corner = (n: number) => {
			const a = (n / sides) * TAU;
			const out = (r + 0.005) * outOfTrue(a, wobble, seed);
			return [Math.sin(a) * out, Math.cos(a) * out] as const;
		};
		const [[x0, z0], [x1, z1]] = [corner(i), corner(i + 1)];
		const on = (t: number, up: number): V3 => [x0 + (x1 - x0) * t, up, z0 + (z1 - z0) * t];
		const s = (i % 2 ? 1 : -1) * h * 0.32;
		p.add(convex([[on(0.1, y - s), on(0.9, y - s), on(0.5, y + s)], [[0, y, 0]]]), { color: mark, tint: 0.02 });
	}
}

/** Pots beyond the plain three. */
export const MORE_POTS = ['amphora', 'bowl', 'cluster', 'planter', 'flask'] as const;

/** Draws a pot of one of the further kinds. */
export function addPot(p: Parts, kind: (typeof MORE_POTS)[number], seed: number, habitat: Habitat): void {
	const clay = clayFor(seed, habitat);
	const paint = PAINTS[(seed >>> 6) % 4]!;
	const mark = paint === 0xf0e4c8 ? PALETTE.terracotta : 0xf0e4c8;
	const wob = 0.018;
	const SEG = 12;
	const { region = 'village' } = habitat;
	const spin = (pts: [number, number][], from: number, to: number, at?: V3, sides = SEG) => p.add(turned(pts, sides, wob, seed), { color: from, top: to, tint: 0.05, at });
	const dark = shade(clay, 0.6);
	const lit = shade(clay, 1.15);
	switch (kind) {
		case 'amphora':
			// Tall and narrow, wider at the shoulder than the hip.
			spin([[0.13, 0], [0.15, 0.03], [0.115, 0.07], [0.19, 0.28], [0.25, 0.5]], dark, clay);
			zigzag(p, 0.262, 0.565, 0.13, paint, mark, SEG, seed, wob);
			spin([[0.25, 0.63], [0.2, 0.74], [0.105, 0.82], [0.09, 0.93]], clay, lit);
			spin([[0.09, 0.925], [0.145, 0.955], [0.15, 0.985], [0.115, 1], [0.08, 0.985]], clay, shade(clay, 1.3));
			spin([[0.08, 0.986], [0.06, 0.9], [0.001, 0.86]], 0x1c120c, dark);
			for (const s of [-1, 1]) p.add(tapered([[s * 0.09, 0.93, 0], [s * 0.22, 0.95, 0], [s * 0.27, 0.84, 0], [s * 0.2, 0.71, 0]], 0.024, 0.03, 5, 5), { color: shade(clay, 0.85), top: lit });
			return;
		case 'bowl':
			// Wide and low, heaped with what grows nearby.
			spin([[0.2, 0], [0.22, 0.03], [0.2, 0.05], [0.3, 0.14]], dark, shade(clay, 0.8));
			zigzag(p, 0.335, 0.225, 0.13, paint, mark, SEG, seed, wob);
			spin([[0.322, 0.29], [0.315, 0.36], [0.345, 0.4], [0.35, 0.43], [0.315, 0.445], [0.28, 0.42]], clay, shade(clay, 1.25));
			spin([[0.285, 0.425], [0.001, 0.36]], 0x1c120c, dark);
			produce(p, region, 0.27, 0.42, 9);
			return;
		case 'cluster':
			// Three small jars set down together, no two alike.
			for (const [x, z, r, h, tone] of [[-0.13, -0.1, 0.17, 0.62, clay], [0.17, -0.06, 0.145, 0.44, aged(PAINTS[(seed >>> 6) % 3]!, 0.3)], [0.0, 0.17, 0.135, 0.31, shade(clay, 1.25)]] as const) {
				spin([[r * 0.62, 0], [r * 0.95, h * 0.24], [r, h * 0.46], [r * 0.82, h * 0.72], [r * 0.5, h * 0.84]], shade(tone, 0.65), tone, [x, 0, z], 9);
				spin([[r * 0.5, h * 0.835], [r * 0.7, h * 0.93], [r * 0.66, h], [r * 0.42, h * 0.97], [r * 0.3, h * 0.86], [0.001, h * 0.8]], shade(tone, 0.95), shade(tone, 1.25), [x, 0, z], 9);
				p.add(turned([[r * 1.0, h * 0.42], [r * 1.05, h * 0.44], [r * 1.05, h * 0.54], [r * 0.98, h * 0.56]], 9, wob, seed), { color: 0xf0e4c8, at: [x, 0, z] });
			}
			return;
		case 'planter': {
			// A cracked-lipped pot something has seeded itself in.
			spin([[0.17, 0], [0.2, 0.03], [0.18, 0.05], [0.26, 0.2]], dark, clay);
			zigzag(p, 0.29, 0.28, 0.13, paint, mark, SEG, seed, wob);
			spin([[0.285, 0.345], [0.26, 0.45], [0.3, 0.5], [0.305, 0.54], [0.265, 0.55]], clay, lit);
			p.add(new CylinderGeometry(0.262, 0.24, 0.05, SEG), { color: 0x2c1d12, top: 0x4a3322, at: [0, 0.5, 0] });
			const turn = p.rng.next() * TAU;
			for (let i = 0; i < 10; i++) {
				const a = turn + (i / 10) * TAU;
				const k = 0.8 + p.rng.next() * 0.4;
				p.add(shape('vessels:frond', () => limb([[0, 0, 0], [0, 0.3, 0.09], [0, 0.4, 0.22], [0, 0.26, 0.35]], 0.06, 0)), { color: 0x2f5e2a, top: i % 3 ? 0x74aa42 : 0xb8d060, tint: 0.12, at: [0, 0.5, 0], rot: [0, a, 0], scale: [1, k, k * 0.92] });
			}
			for (let i = 0; i < 3; i++) p.add(shape('vessels:bud', () => new OctahedronGeometry(0.045, 0)), { color: 0xc04a6a, top: 0xf4a0b0, at: [Math.sin(turn + i * 2.1) * 0.1, 0.84 + i * 0.045, Math.cos(turn + i * 2.1) * 0.1] });
			return;
		}
		case 'flask': {
			// A round-bellied flask in a wicker jacket, corked.
			const straw = aged(PALETTE.straw, habitat.wild ?? 0);
			for (let i = 0; i < 5; i++) {
				const y = 0.03 + i * 0.062;
				const r = [0.24, 0.29, 0.32, 0.33, 0.325][i]!;
				p.add(turned([[r - 0.02, y - 0.034], [r + 0.012, y - 0.012], [r + 0.012, y + 0.014], [r - 0.02, y + 0.036]], SEG, wob, seed), { color: shade(straw, i % 2 ? 0.62 : 0.8), top: shade(straw, i % 2 ? 0.85 : 1.08), tint: 0.16 });
			}
			const glass = [0x3e6a4a, 0x3d5f8a, 0x7a3a3a][(seed >>> 4) % 3]!;
			spin([[0.31, 0.3], [0.29, 0.38], [0.2, 0.48], [0.1, 0.54], [0.078, 0.62], [0.074, 0.76]], glass, shade(glass, 1.7));
			spin([[0.074, 0.755], [0.108, 0.765], [0.108, 0.8], [0.07, 0.81]], shade(glass, 1.4), shade(glass, 2));
			p.add(new CylinderGeometry(0.062, 0.05, 0.1, 7), { color: 0x9a6c3c, top: 0xdcb27a, at: [0, 0.84, 0] });
			p.add(new TorusGeometry(0.094, 0.016, 4, 9), { color: 0xc8b07a, at: [0, 0.6, 0], rot: [HALF, 0, 0] });
			for (const s of [-1, 1]) p.add(tapered([[s * 0.1, 0.6, 0], [s * 0.26, 0.6, 0], [s * 0.34, 0.4, 0], [s * 0.325, 0.28, 0]], 0.022, 0.022, 5, 4), { color: shade(straw, 0.6), top: straw });
			return;
		}
	}
}

/** What stands on or in a crate. `heap` is open at the top, so nothing is drawn across its lid. */
export const MORE_CRATES = ['heap', 'box', 'sack'] as const;

/** A crate's load, on a lid at `y`. */
export function addCrateLoad(p: Parts, kind: (typeof MORE_CRATES)[number], y: number, seed: number, { region = 'village', wild = 0 }: Habitat): void {
	switch (kind) {
		case 'heap':
			produce(p, region, 0.36, y - 0.08, 13, true);
			return;
		case 'box': {
			// A smaller box set on it askew, its lid strapped.
			const s = 0.46;
			const h = 0.3;
			const turn = 0.32 + (seed % 5) * 0.09;
			const wood = aged([0x8a5a34, 0x5e7a78, 0x9a4a34][(seed >>> 5) % 3]!, wild);
			const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
			for (const [i, face] of [0, HALF, Math.PI, -HALF].entries()) {
				const a = turn + face;
				const wide = i % 2 ? s * 0.8 : s;
				const deep = (i % 2 ? s : s * 0.8) / 2;
				for (const k of [0, 1]) board(p, wide, h / 2 - 0.006, 0.03, { color: wood, sides: 'open', vary: 0.16, at: [Math.sin(a) * deep, y + 0.03 + h * (0.25 + k * 0.5), Math.cos(a) * deep], rot: [0, a, 0] });
			}
			board(p, s + 0.05, s * 0.8 + 0.05, 0.045, { color: shade(wood, 1.2), sides: 'open', at: [0, y + 0.045 + h, 0], rot: [-HALF, turn, 0] });
			for (const k of [-0.14, 0.14]) board(p, 0.05, s * 0.8 + 0.09, 0.03, { color: 0x544e4a, sides: 'open', at: [cx * k, y + 0.075 + h, -cz * k], rot: [-HALF, turn, 0] });
			return;
		}
		case 'sack': {
			// A tied sack slumped on the lid.
			const cloth = aged([0xc4a470, 0xb8946a, 0xd0c09a][(seed >>> 5) % 3]!, wild);
			const turn = p.rng.next() * TAU;
			const [tx, tz] = [Math.sin(turn) * 0.05, Math.cos(turn) * 0.05];
			p.add(lumpy(turned([[0.2, 0], [0.32, 0.06], [0.34, 0.15], [0.25, 0.28], [0.1, 0.36], [0.055, 0.39]], 10), 0.07, seed), { color: shade(cloth, 0.62), top: cloth, tint: 0.07, at: [0, y + 0.03, 0], rot: [0, turn, 0.05] });
			p.add(turned([[0.055, 0], [0.12, 0.1], [0.06, 0.075], [0.001, 0.03]], 8, 0.12, seed), { color: shade(cloth, 0.8), top: shade(cloth, 1.15), at: [tx * 0.3, y + 0.41, tz * 0.3], rot: [0.12, turn, 0.1] });
			p.add(new TorusGeometry(0.064, 0.018, 4, 8), { color: 0x7a4a2a, at: [0, y + 0.42, 0], rot: [HALF, 0, 0] });
			board(p, 0.13, 0.12, 0.012, { color: 0x8a5a3a, sides: 'open', at: [0, y + 0.19, 0.325], rot: [-0.24, 0, 0.12] });
		}
	}
}

/** What a barrel is doing besides standing there. `lying` is turned on its side by the caller. */
export const MORE_BARRELS = ['heap', 'lying', 'tools', 'covered', 'keg'] as const;

/** A standing barrel's load, over a rim `r` across at `y`. */
export function addBarrelLoad(p: Parts, kind: (typeof MORE_BARRELS)[number], y: number, r: number, seed: number, { region = 'village', wild = 0 }: Habitat): void {
	switch (kind) {
		case 'heap':
			produce(p, region, r * 0.95, y - 0.03, 9);
			return;
		case 'tools': {
			// Long handles leaning out over the rim: oars and a rod by the river, rakes and a broom elsewhere.
			const pole = { color: 0x6a4a2c, top: aged(0xc89a5e, wild), tint: 0.08 };
			const turn = (seed % 7) * 0.2 - 0.6;
			const spots: [number, number, number][] = [[turn, 0.24, 0.62], [turn + 2.2, 0.2, 0.46], [turn + 4.1, 0.26, 0.54]];
			for (const [i, [a, out, up]] of spots.entries()) {
				const at = (k: number): V3 => [Math.sin(a) * out * k, y - 0.06 + up * k, Math.cos(a) * out * k];
				const head = at(1);
				p.add(limb([[-Math.sin(a) * 0.1, y - 0.06, -Math.cos(a) * 0.1], head], 0.028, 0.022), pole);
				const lean = Math.atan2(out + 0.1, up);
				const rot: V3 = [lean, a, 0];
				if (region === 'river' && i < 2) board(p, 0.15, 0.34, 0.03, { color: i ? 0x5a8a94 : 0xd8c08a, at: at(1.05), rot });
				else if (i === 0) {
					board(p, 0.3, 0.05, 0.04, { color: 0x8a5a34, at: head, rot });
					for (const x of [-0.12, -0.04, 0.04, 0.12]) p.add(limb([[head[0] + Math.cos(a) * x, head[1], head[2] - Math.sin(a) * x], [head[0] + Math.cos(a) * x + Math.sin(a) * 0.12, head[1] + 0.02, head[2] - Math.sin(a) * x + Math.cos(a) * 0.12]], 0.014, 0), { color: 0x544e4a });
				} else if (i === 1) p.add(turned([[0.02, 0], [0.05, 0.02], [0.1, 0.24], [0.001, 0.2]], 7, 0.1, seed), { color: 0x9a7a34, top: PALETTE.straw, tint: 0.16, at: at(0.9), rot });
			}
			return;
		}
		case 'covered': {
			// Waxed cloth pulled over the top and roped down.
			const cloth = aged([0x4a6a8a, 0xb8945a, 0x8a3a34][(seed >>> 5) % 3]!, wild);
			p.add(turned([[r + 0.1, y - 0.17], [r + 0.075, y - 0.02], [r * 0.8, y + 0.07], [r * 0.3, y + 0.125], [0.001, y + 0.13]], 12, 0.035, seed), { color: shade(cloth, 0.66), top: shade(cloth, 1.2), tint: 0.07 });
			p.add(hoop(r + 0.088, y - 0.09, 0.03, 0.016, 12), { color: 0xd0b078 });
			for (const s of [-1, 1]) p.add(tapered([[0, 0, 0], [s * 0.05, -0.05, 0.02], [s * 0.07, -0.14, 0.015]], 0.015, 0.01, 3, 4), { color: 0xd0b078, at: [0.05, y - 0.09, r + 0.09] });
			return;
		}
		case 'keg': {
			// A little keg stood on its head.
			const wood = aged(0x8a5a34, wild);
			const at: V3 = [0.03, y + 0.015, -0.02];
			p.add(turned([[0.15, 0], [0.19, 0.09], [0.2, 0.17], [0.19, 0.25], [0.15, 0.34], [0.12, 0.34], [0.115, 0.31], [0.001, 0.31]], 10), { color: shade(wood, 0.8), top: shade(wood, 1.4), tint: 0.14, at });
			for (const [h, k] of [[0.07, 0.186], [0.27, 0.186]] as const) p.add(hoop(k, h, 0.04, 0.012, 10), { color: 0xa87a3a, at });
			return;
		}
		case 'lying':
			// Chocks either side, so it stays where it was rolled.
			for (const s of [-1, 1]) p.add(convex([[[0, 0, -0.16], [0.2, 0, -0.16], [0.2, 0, 0.16], [0, 0, 0.16]], [[0, 0, -0.16], [0, 0, 0.16], [0.17, 0.16, 0.16], [0.17, 0.16, -0.16]], [[0.2, 0, -0.16], [0.2, 0, 0.16], [0.17, 0.16, 0.16], [0.17, 0.16, -0.16]], [[0, 0, 0.16], [0.2, 0, 0.16], [0.17, 0.16, 0.16]], [[0, 0, -0.16], [0.2, 0, -0.16], [0.17, 0.16, -0.16]]]), { color: 0x6a4a2c, top: 0xb8864e, at: [s * 0.13, 0, 0], rot: [0, s > 0 ? 0 : Math.PI, 0] });
	}
}

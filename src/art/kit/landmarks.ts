import { CylinderGeometry, IcosahedronGeometry } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addCracks, addMossCap, addStone, addTuft, hewn } from './carve';
import { addBareTree, addClump, addTrunk, limb } from './foliage';
import { board } from './joinery';
import { lumpy, type Parts, shape } from './parts';
import { addBrackets, addToadstool, lie } from './timber';
import { cooled, RUSSET } from './trees';

/**
 * Big one-off pieces that stand in a wooded boundary, so a room is known by the thing at its edge.
 * They lean out over the wall's line, not into the room: the boundary's collider is the only one they need.
 */

type P3 = [number, number, number];

/** Metres of boundary each takes up. */
export const LANDMARK_SPAN = { 'great-oak': 4.6, arch: 4, crag: 4.2, toadstools: 3.4, golden: 3.6, heron: 3.2, 'boat-ribs': 5, 'watch-stone': 3, 'net-poles': 3.6 };

export type Landmark = keyof typeof LANDMARK_SPAN;

const STONE = { color: PALETTE.stoneDark, top: 0xaaa28c };

/** Puts a landmark at (x, z) on the boundary's outer edge, its front turned to `into`, the heading of the room. */
export function addLandmark(p: Parts, kind: Landmark, x: number, z: number, into: number, wild: number): void {
	const [s, c] = [Math.sin(into), Math.cos(into)];
	/** A spot `right` along the boundary, `front` towards the room, `up` off the floor. */
	const at = (right: number, up: number, front: number): P3 => [x + c * right + s * front, up, z - s * right + c * front];
	const { rng } = p;

	/** One block of stone, with moss on its top. */
	const block = (right: number, front: number, y: number, w: number, d: number, h: number, { lean = 0, moss = true, square = 0.7 } = {}): void => {
		const stone = hewn(rng, { w, d, h, square, taper: 0.06, sides: 6, shoulders: 3, shoulder: 0.88, slant: 0.12 });
		const place = { at: at(right, y, front), rot: [0, into, lean] as P3 };
		addStone(p, stone, { ...STONE, ...place });
		addCracks(p, stone, 1, { ...place, width: 0.04 });
		if (moss) addMossCap(p, stone, { x: -w * 0.05, rx: w * 0.4, rz: d * 0.4, thick: 0.05, drop: h * 0.25, ...place });
	};
	const foliage = (spot: P3, size: P3): void => addClump(p, spot, { size, core: 0x1e4426, low: 0x2c6230, high: 0x6a9e46, leaves: 18 });

	switch (kind) {
		case 'great-oak': {
			// Older than the kingdom: a trunk as wide as a door, hollow at the foot.
			const [tx, , tz] = at(0, 0, -1.15);
			addTrunk(p, tx, tz, 0.78, 3, { top: 0.72, roots: 0.7 });
			p.add(shape('landmark:hollow', () => lumpy(new IcosahedronGeometry(1, 1), 0.1, 4)), { color: 0x0e0a08, top: 0x1e140e, tint: 0.02, at: at(0, 0.62, -0.5), rot: [0, into, 0], scale: [0.36, 0.7, 0.16] });
			addBrackets(p, lie(at(0, 0, -1.15), [0, into, 0]), { angle: 0.75, radius: 0.72, y: 1.25, count: 4, size: 0.24 });
			const ramp = cooled({ shade: 0x263e1c, low: 0x3a5c24, leaf: 0x5c8430, sun: 0x86a03c, top: 0xb8bc54 }, wild);
			for (let i = 0; i < 7; i++) {
				const a = (i / 7) * Math.PI * 2 + rng.next() * 0.3;
				const off = 1.5 + rng.next() * 0.25;
				const spot = at(Math.sin(a) * off * 1.15, 3.3 + (i % 2) * 0.55, -1.4 + Math.cos(a) * off * 0.62);
				p.add(limb([[tx, 2.4, tz], [(tx + spot[0]) / 2, 3.1, (tz + spot[2]) / 2], spot], 0.3, 0.1), { color: PALETTE.barkDark, top: PALETTE.bark });
				const k = 0.92 + rng.next() * 0.2;
				addClump(p, spot, { size: [k, k * 0.62, k], core: ramp.shade, low: ramp.low, high: i % 2 ? ramp.sun : ramp.leaf, leaves: 26 });
			}
			addClump(p, at(0, 4.5, -1.4), { size: [1.35, 0.75, 1.2], core: ramp.shade, low: ramp.low, high: ramp.top, leaves: 34 });
			return;
		}
		case 'golden': {
			// One tree turned gold before the rest.
			const [tx, , tz] = at(0, 0, -0.85);
			addTrunk(p, tx, tz, 0.34, 2.6, { roots: 1 });
			for (let i = 0; i < 8; i++) {
				const up = i / 7;
				const a = i * 2.4 + rng.next() * 0.4;
				const off = 1.05 * (1 - up * 0.75);
				const k = 0.86 - up * 0.2;
				addClump(p, at(Math.sin(a) * off, 2.65 + up * 1.85, -0.95 + Math.cos(a) * off * 0.7), { size: [k, k * 0.8, k], core: RUSSET.shade, low: RUSSET.low, high: up > 0.6 ? RUSSET.top : up > 0.25 ? RUSSET.sun : RUSSET.leaf, leaves: 26 });
			}
			return;
		}
		case 'arch':
			// What is left of a gate: both sides stand, and the arch between them has slipped but not fallen.
			for (const side of [-1, 1]) for (const [y, w, front] of [[0, 0.98, -0.5], [0.76, 0.82, -0.54], [1.46, 0.86, -0.47]] as const) block(side * 1.3, front, y, w, 0.82, 0.8, { moss: false });
			block(-1.12, -0.52, 2.18, 1, 0.86, 0.72, { lean: -0.3 });
			block(-0.42, -0.45, 2.7, 0.95, 0.8, 0.62, { lean: -0.12 });
			block(0.44, -0.49, 2.62, 0.95, 0.84, 0.62, { lean: 0.22 });
			block(1.14, -0.55, 2.14, 0.98, 0.86, 0.68, { lean: 0.34, moss: false });
			block(0.45, -0.1, 0, 0.66, 0.5, 0.4, { lean: 0.14 });
			foliage(at(-1.72, 1.7, -0.2), [0.36, 0.8, 0.34]);
			foliage(at(-0.9, 3.15, -0.6), [0.62, 0.28, 0.42]);
			foliage(at(1.6, 0.5, -0.1), [0.42, 0.46, 0.36]);
			return;
		case 'crag':
			// A split ledge pushing up through the wood.
			block(-0.3, -1.05, 0, 1.9, 1.5, 3.7, { square: 0.5 });
			block(0.95, -0.85, 0, 1.4, 1.2, 2.5, { lean: 0.06, square: 0.5 });
			block(-1.45, -0.75, 0, 1.2, 1, 1.7, { lean: -0.08, square: 0.4 });
			block(0.25, -0.25, 0, 1.1, 0.7, 0.8, { square: 0.4 });
			foliage(at(-0.4, 3.75, -1.1), [0.55, 0.34, 0.45]);
			addTuft(p, ...flat(at(1.6, 0, -0.2)), 0.5, 6);
			return;
		case 'watch-stone': {
			// A tall leaning stone, mossed on top, with two fallen at its foot.
			const stone = hewn(rng, { w: 1.15, d: 0.7, h: 3.5, square: 0.45, taper: 0.1, sides: 7, shoulders: 4, shoulder: 0.86 });
			const place = { at: at(0, 0, -0.65), rot: [0.03, into, 0.09] as P3 };
			addStone(p, stone, { ...STONE, ...place });
			addCracks(p, stone, 2, { ...place, width: 0.05 });
			addMossCap(p, stone, { rx: 0.42, rz: 0.26, thick: 0.06, drop: 0.7, ...place });
			block(0.85, -0.3, 0, 0.7, 0.55, 0.55);
			block(-0.8, -0.35, 0, 0.55, 0.5, 0.36);
			return;
		}
		case 'toadstools':
			for (const [right, front, r, tall, lean] of [[-0.55, -0.75, 0.92, 2.1, 0.06], [0.7, -0.55, 0.66, 1.35, -0.09], [-1.35, -0.4, 0.42, 0.8, 0.12], [0.1, -0.12, 0.3, 0.5, -0.05]] as const) {
				addToadstool(p, at(right, 0, front), r, tall, { lean, color: r > 0.6 ? PALETTE.mushroom : 0xc98a3c, spots: 7 });
			}
			return;
		case 'heron': {
			// A drowned tree with a heron's nest in its fork, and the heron.
			const [tx, , tz] = at(0, 0, -0.95);
			addBareTree(p, tx, tz, 4.3, 1.5, { color: 0x5e564c, top: 0xc0b69e });
			const nest = 2.75;
			p.add(shape('landmark:nest', () => lumpy(new CylinderGeometry(1, 0.62, 0.5, 9, 1), 0.16, 6)), { color: 0x4a3826, top: 0x94784e, tint: 0.2, at: [tx, nest, tz], scale: [0.66, 0.5, 0.66] });
			for (let i = 0; i < 9; i++) {
				const a = (i / 9) * Math.PI * 2;
				p.add(limb([[tx + Math.sin(a) * 0.5, nest + 0.1, tz + Math.cos(a) * 0.5], [tx + Math.sin(a + 0.5) * 0.98, nest + 0.2 + (i % 3) * 0.08, tz + Math.cos(a + 0.5) * 0.98]], 0.035, 0), { color: 0x6a5236, top: 0xa88a5c });
			}
			// Side on to the room, so its neck and bill make the outline.
			const bird = (up: number, along: number): P3 => [tx + c * along * 1.7, nest + 0.15 + up * 1.7, tz - s * along * 1.7];
			for (const leg of [-0.05, 0.05]) p.add(limb([bird(0.05, leg), bird(0.42, leg)], 0.03, 0.03), { color: 0x4a4038 });
			p.add(shape('landmark:heron', () => lumpy(new IcosahedronGeometry(1, 1), 0.06, 3)), { color: 0x74889a, top: 0xc4d0d8, at: bird(0.5, -0.05), rot: [-0.35, into + Math.PI / 2, 0], scale: [0.32, 0.32, 0.62] });
			p.add(tapered([bird(0.58, 0.22), bird(0.82, 0.36), bird(1.02, 0.2), bird(1.2, 0.28)], 0.11, 0.09, 5, 5), { color: 0xd8dee0, top: 0xf4f4ec });
			p.add(limb([bird(1.22, 0.24), bird(1.18, 0.72)], 0.09, 0), { color: 0xd89a3a, top: 0xf0c050 });
			p.add(limb([bird(1.27, 0.32), bird(1.22, -0.12)], 0.06, 0), { color: 0x2a2e38 });
			return;
		}
		case 'boat-ribs': {
			// The bones of a barge the river left, bow in the air.
			const wood = { color: 0x4e4236, top: 0xa8947a, tint: 0.12 };
			p.add(tapered([at(-2.2, 0.1, -0.7), at(0, 0.14, -0.75), at(1.7, 0.45, -0.8), at(2.3, 1.9, -0.8)], 0.17, 0.12, 8, 5), wood);
			for (let i = 0; i < 6; i++) {
				const right = -1.9 + i * 0.68;
				const y = 0.12 + Math.max(0, right) * 0.16;
				const tall = [0.75, 1.35, 1.7, 1.3, 1.75, 1.45][i]!;
				for (const side of [-1, 1]) {
					// A rib or two is gone from the near side.
					if (side === 1 && (i === 1 || i === 3)) continue;
					const k = tall * (side === 1 ? 0.72 : 1);
					p.add(tapered([at(right, y, -0.75), at(right, y + k * 0.35, -0.75 + side * 0.46), at(right + 0.04, y + k, -0.75 + side * 0.52)], 0.085, 0.05, 4, 4), wood);
				}
			}
			for (const [y, len] of [[0.55, 2.6], [0.95, 1.7]] as const) board(p, len, 0.24, 0.05, { color: 0x7a6650, top: 0xa08a6c, at: at(-0.3, y, -1.22), rot: [0, into, 0.05] });
			foliage(at(-1.9, 0.5, -0.5), [0.5, 0.42, 0.4]);
			return;
		}
		case 'net-poles': {
			// Poles leaning together, a net and its floats hung out on them.
			const pole = { color: 0x5a4632, top: 0xb09468, tint: 0.1 };
			const tops: P3[] = [at(-1.25, 2.9, -0.6), at(0.1, 3.35, -0.7), at(1.35, 2.7, -0.6)];
			for (const [i, top] of tops.entries()) p.add(tapered([at(-1.45 + i * 1.35, 0, -0.35 - (i % 2) * 0.5), top], 0.075, 0.05, 2, 5), pole);
			for (let i = 0; i < 2; i++) {
				const [a, b] = [tops[i]!, tops[i + 1]!];
				const cells = 6;
				const hang = (t: number, down: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.15 - Math.sin(t * Math.PI) * 0.4 - down, a[2] + (b[2] - a[2]) * t];
				for (let k = 0; k <= cells; k++) {
					const t = k / cells;
					p.add(limb([hang(t, 0), hang(Math.min(1, t + 0.16), 0.55), hang(t, 1.15)], 0.018, 0.014), { color: 0x8a7a52, top: 0xd0bc88 });
					// The second net hangs from the first one's last strand.
					if (i === 0 || k > 0) p.add(limb([hang(t, 0), hang(Math.max(0, t - 0.16), 0.55), hang(t, 1.15)], 0.018, 0.014), { color: 0x8a7a52, top: 0xd0bc88 });
					if (k % 2 === 0 && (i === 0 || k > 0)) p.add(shape('landmark:float', () => new IcosahedronGeometry(0.11, 0)), { color: 0xb8452f, top: 0xf08a5a, at: hang(t, 0) });
				}
			}
			return;
		}
	}
}

const flat = ([x, , z]: P3): [number, number] => [x, z];

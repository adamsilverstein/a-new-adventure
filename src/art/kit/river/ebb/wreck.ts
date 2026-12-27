import { Group, type Mesh } from 'three';
import { tapered } from '../../../creatures/shapes';
import { materials } from '../../../materials';
import { PALETTE } from '../../../palette';
import { Parts } from '../../parts';
import { board, Faces, frond, lashing, limb, pebble, type Point } from '../joinery';

/** The open sky on wet timber, so that the hull shows in its own shade. */
const timber = materials.vertex.clone();
timber.emissive.set(0x141d22);

const HALF = 2.7;
const STATIONS = 14;
const STRAKES = 6;

/** A point on the hull: `t` from stern (-1) to bow (1), `k` from the keel (0) to the rail (1), `side` 1 towards the camera. */
function hullAt(t: number, k: number, side: number, out = 0): Point {
	const beam = 0.95 * (1 - Math.abs(t) ** (t > 0 ? 2.1 : 3.4)) + 0.03;
	const sheer = 0.92 + 0.42 * t * t;
	const keel = -0.12 + 0.3 * Math.abs(t) ** 5;
	return [t * HALF, keel + (sheer - keel) * k ** 1.35, side * (beam * Math.sin((k * Math.PI) / 2) ** 0.7 + out)];
}

/**
 * A river trader that went down long ago, 5.4 m along x with its bow to +x, heeled towards the camera:
 * planked on the far side, bare ribs on the near one, its mast snapped and its sail in rags. Weed and
 * mussels where the river has had it.
 */
export function wreck(seed = 1): Group {
	const p = new Parts(seed);
	const rng = p.rng;
	const at = (i: number) => (i / STATIONS) * 2 - 1;
	const inside = (t: number): Point => [t * HALF, 0.7, 0];
	const WOOD = [0x6b4c36, 0x7d5a3f, 0x5c4231, 0x876649];
	const TOP = [0x9a7a5a, 0xab8a66, 0x8a7154, 0x9a9464];
	for (const side of [-1, 1]) {
		for (let s = 0; s < STRAKES; s++) {
			for (let i = 0; i < STATIONS; i++) {
				const [a, b] = [at(i), at(i + 1)];
				// Staved in: the near side keeps its stern, a few low planks and the bow.
				const mid = (a + b) / 2;
				if (side > 0 && s > 0 && mid > -0.5 && mid < 0.72) continue;
				if (side > 0 && s > 3 && mid > -0.72 && mid < 0.8) continue;
				if (side < 0 && s === 5 && (i === 6 || i === 7 || i === 10)) continue;
				if (side < 0 && s === 4 && i === 7) continue;
				const [lo, hi] = [s / STRAKES, (s + 1) / STRAKES];
				const f = new Faces();
				const c = inside(mid);
				f.outward(hullAt(a, lo, side, 0.06), hullAt(b, lo, side, 0.06), hullAt(b, hi, side, 0.015), hullAt(a, hi, side, 0.015), c);
				// The inside of the plank, and its top edge.
				const inner = [hullAt(a, lo, side, 0.0), hullAt(b, lo, side, 0.0), hullAt(b, hi, side, -0.045), hullAt(a, hi, side, -0.045)] as const;
				f.outward(inner[0], inner[1], inner[2], inner[3], [mid * HALF, 0.4, side * 4]);
				f.quad(hullAt(a, hi, side, 0.015), hullAt(b, hi, side, 0.015), inner[2], inner[3]).quad(inner[3], inner[2], hullAt(b, hi, side, 0.015), hullAt(a, hi, side, 0.015));
				p.add(f.build(), { color: WOOD[(s + i) % 4]!, top: TOP[(s * 3 + i) % 4]!, tint: 0.14 });
			}
		}
	}
	// Ribs: broken off at different heights where the planks are gone.
	for (let i = 1; i < STATIONS; i++) {
		const t = at(i);
		for (const side of [-1, 1]) {
			const tall = side < 0 ? 1.04 : 0.62 + rng.next() * 0.55;
			const pts = [0.02, 0.3, 0.62, tall].map((k) => hullAt(t, Math.min(k, 1.12), side, -0.05));
			p.add(limb(pts, 0.085, 0.055, 4, 5), { color: 0x735439, top: 0xb39470 });
		}
		if (i % 2) p.add(board(rng, 1.5, 0.07, 0.2, 0.2), { color: 0x4a3626, top: 0x7a6248, at: [t * HALF, 0.02, 0], rot: [0, Math.PI / 2, 0] });
	}
	// Keel, stem and stern posts.
	p.add(limb([[-HALF - 0.1, 0.02, 0], [0, -0.16, 0], [HALF - 0.05, 0.05, 0]], 0.11, 0.1, 6, 5), { color: 0x3a281c, top: 0x5c4632 });
	p.add(limb([[HALF - 0.2, 0, 0], [HALF + 0.12, 0.7, 0], [HALF + 0.2, 1.5, 0], [HALF - 0.12, 1.95, 0], [HALF - 0.4, 1.8, 0]], 0.13, 0.05, 8, 6), { color: 0x735037, top: 0xb8965f });
	p.add(limb([[-HALF + 0.05, 0, 0], [-HALF - 0.18, 0.8, 0], [-HALF - 0.16, 1.5, 0]], 0.13, 0.09, 4, 5), { color: 0x4a3324, top: 0x8a6c4c });
	// A scrap of deck at the stern.
	for (let i = 0; i < 4; i++) p.add(board(rng, 1.45 - i * 0.05, 0.05, 0.22, 0.25), { color: 0x5b402c, top: 0x957a58, at: [-HALF + 0.42 + i * 0.25, 1.06 - i * 0.03, 0.05], rot: [0, Math.PI / 2 + (rng.next() - 0.5) * 0.08, 0.02] });
	// The mast, snapped and leaning on the far rail, with its yard and the rags of a sail.
	p.add(limb([[-0.35, 0, 0], [-0.1, 1.2, -0.15], [0.35, 2.7, -0.42]], 0.13, 0.09, 5, 6), { color: 0x78593c, top: 0xbfa277 });
	for (let i = 0; i < 4; i++) p.add(tapered([[0.33 + i * 0.03, 2.62, -0.42], [0.42 + i * 0.05, 2.95 + (i % 2) * 0.12, -0.5 + i * 0.05]], 0.035, 0.006, 1, 4), { color: 0xc8ac7c });
	const yard: Point[] = [[-1.05, 1.72, -0.12], [0.2, 2.1, -0.3], [1.55, 2.2, -0.42]];
	p.add(limb(yard, 0.06, 0.045, 4, 5), { color: 0x5b442e, top: 0xa88a60 });
	p.add(lashing(0.16, 0.2), { color: 0xa88a54, top: PALETTE.cloth, at: [0.18, 2.1, -0.3], rot: [0, 0, -0.25] });
	const cloth = new Faces();
	const hang = (u: number, v: number): Point => {
		const x = -1.0 + u * 2.4;
		const rag = 0.62 + 0.38 * Math.sin(u * 9.0 + 1) * Math.cos(u * 23);
		return [x + v * 0.1, 1.72 + u * 0.46 - v * 1.05 * rag, -0.14 - u * 0.26 + Math.sin(u * 8 + v * 2.4) * 0.1 * v + v * 0.12];
	};
	const NU = 9;
	for (let i = 0; i < NU; i++) {
		if (i === 4) continue;
		for (let j = 0; j < 2; j++) {
			const q = [hang(i / NU, j / 2), hang((i + 1) / NU, j / 2), hang((i + 1) / NU, (j + 1) / 2), hang(i / NU, (j + 1) / 2)] as const;
			cloth.quad(q[0], q[1], q[2], q[3]).quad(q[3], q[2], q[1], q[0]);
		}
	}
	p.add(cloth.build(), { color: 0x7d6a52, top: 0xc9b48c, tint: 0.12 });
	// Weed hanging from the rail and the yard, mussels along the turn of the hull.
	for (let i = 0; i < 26; i++) {
		const t = rng.range(-0.95, 0.95);
		const side = i % 3 ? -1 : 1;
		const high = i % 5 === 0;
		const [x, y, z] = high ? ([rng.range(-0.9, 1.4), 1.98, -0.28] as Point) : hullAt(t, side > 0 ? rng.range(0.15, 0.6) : rng.range(0.7, 1), side, 0.08);
		const len = rng.range(0.25, 0.6);
		const sway = rng.range(-0.1, 0.1);
		p.add(frond([[x, y, z], [x + sway, y - len * 0.55, z + side * 0.05], [x + sway * 1.6, y - len, z + side * 0.04]], [0.05, 0.075, 0], [1, 0, 0], [0, 0, side]), { color: 0x2c4a26, top: i % 2 ? 0x7f9a3e : 0x5a7c34, tint: 0.15 });
	}
	for (let i = 0; i < 34; i++) {
		const side = i % 2 ? 1 : -1;
		const [x, y, z] = hullAt(rng.range(-0.9, 0.9), rng.range(0.08, 0.5), side, 0.07);
		p.add(pebble(rng, rng.range(0.03, 0.065), 0.05, 5), { color: 0x2a2c38, top: i % 4 ? 0x5e6478 : 0xc8ccd0, at: [x, y, z], rot: [side * 0.9, 0, 0] });
	}
	const g = new Group();
	g.name = 'ebb:wreck';
	const body: Mesh = p.build('ebb:wreck:mesh', timber);
	// Down by the bow and lying over towards the camera, sunk to its bilge.
	body.rotation.set(0.24, 0.14, -0.07);
	body.position.y = -0.16;
	g.add(body);
	return g;
}

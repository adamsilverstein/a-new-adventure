import type { Group, Mesh } from 'three';
import { BoxGeometry, CylinderGeometry, TorusGeometry } from 'three';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import type { Parts } from '../parts';
import { parts, RIVER, wrap } from './common';
import { block, board, Faces, lashing, limb, type Point } from './joinery';

const HALF = 1.45;
const STRAKES = 5;
const STATIONS = 10;

/** A point on the hull: `t` from stern (-1) to bow (1), `k` from the keel (0) to the gunwale (1). */
function hullAt(t: number, k: number, sx: number, out = 0): Point {
	const beam = 0.58 * (1 - Math.pow(Math.abs(t), 2.6)) + 0.02;
	const sheer = 0.32 + 0.14 * t * t;
	const keel = -0.08 + 0.12 * Math.pow(Math.abs(t), 4);
	return [sx * (beam * Math.sin((k * Math.PI) / 2) ** 0.75 + out), keel + (sheer - keel) * Math.pow(k, 1.5), t * HALF];
}

/** The clinker skin: strakes that each lap over the one below, so every seam throws a line. */
function addHull(p: Parts, hole = false): void {
	const at = (i: number) => (i / STATIONS) * 2 - 1;
	for (let s = 0; s < STRAKES; s++) {
		for (const sx of [-1, 1]) {
			const f = new Faces();
			for (let i = 0; i < STATIONS; i++) {
				if (hole && sx > 0 && (s === 1 || s === 2) && (i === 5 || i === 6)) continue;
				const [a, b] = [at(i), at(i + 1)];
				const lo = s / STRAKES;
				const hi = (s + 1) / STRAKES;
				const inside: Point = [0, 0.4, (at(i) * HALF + at(i + 1) * HALF) / 2];
				f.outward(hullAt(a, lo, sx, 0.035), hullAt(b, lo, sx, 0.035), hullAt(b, hi, sx, 0.008), hullAt(a, hi, sx, 0.008), inside);
				// The lap's lower edge, facing the keel.
				if (s) f.outward(hullAt(a, lo, sx, 0.035), hullAt(b, lo, sx, 0.035), hullAt(b, lo, sx), hullAt(a, lo, sx), [sx * 0.4, 1, inside[2]]);
			}
			p.add(f.build(), { color: s % 2 ? 0x6a4428 : 0x7a5030, top: s === STRAKES - 1 ? 0x9a6a40 : 0x8a5a36, tint: 0.09 });
		}
	}
}

/** Stem and stern posts, curving up from the keel. */
function addPosts(p: Parts, rise: number): void {
	for (const s of [-1, 1]) {
		p.add(limb([[0, -0.1, s * 1.2], [0, 0.08, s * 1.46], [0, 0.46 + rise, s * 1.52]], 0.05, 0.045, 3, 4), { color: PALETTE.timberDark, top: PALETTE.timber });
	}
	p.add(new BoxGeometry(0.08, 0.1, 2.5), { color: PALETTE.timberDark, at: [0, -0.1, 0] });
}

/** Metres from the middle of an oar's shaft to its collar, where it lies in the rowlock. */
const COLLAR = 0.3;

function addOar(p: Parts, at: Point, rot: Point): void {
	const shaft = new CylinderGeometry(0.022, 0.026, 1.5, 5);
	const blade = new BoxGeometry(0.15, 0.5, 0.025);
	const grip = lashing(0.036, 0.16);
	blade.translate(0, 0.95, 0);
	grip.translate(0, -COLLAR, 0);
	for (const [g, color, top] of [[shaft, 0x8a6a48, RIVER.deckTop], [blade, RIVER.deck, RIVER.newDeck], [grip, 0x5a3a22, 0x5a3a22]] as const) p.add(g, { color, top, at, rot });
}

/**
 * A small rowing boat, 3 m long along z: lapped strakes on bent ribs, thwarts, oars and a coil of
 * line. `capsized` turns it over, half sunk, with a plank stove in (a `died` state). `loose` has its
 * oars as parts of their own, `oar:-1` and `oar:1`, turning about their collars, to be rowed with.
 */
export function boat({ capsized = false, loose = false, seed = 1 }: { capsized?: boolean; loose?: boolean; seed?: number } = {}): Group {
	const p = parts(seed);
	const at = (i: number) => (i / STATIONS) * 2 - 1;
	if (capsized) {
		addHull(p, true);
		addPosts(p, 0);
		// Ribs behind the hole, over the dark inside.
		const dark = new Faces();
		const deep = [[0, 0.07], [0.3, 0.07], [0.6, 0.02], [0.75, 0.01]] as const;
		const within = (t: number, j: number): Point => {
			const [x, y, z] = hullAt(t, deep[j]![0], 1);
			return [x, y + deep[j]![1], z];
		};
		for (const [a, b] of [[-0.2, 0.2], [0.2, 0.6]] as const) for (let j = 0; j < 3; j++) dark.outward(within(a, j), within(b, j), within(b, j + 1), within(a, j + 1), [0, 1, 0.3]);
		p.add(dark.build(), { color: 0x14100c });
		for (const z of [0.12, 0.4]) p.add(tapered([[0.12, -0.02, z], [0.42, 0.04, z], [0.56, 0.24, z]], 0.035, 0.03, 3, 4), { color: PALETTE.timberDark });
		p.add(board(p.rng, 0.42, 0.03, 0.1, 0.12), { color: 0x7a5030, top: 0xc8a878, at: [0.55, -0.03, 0.32], rot: [0.3, 1.1, 0.5] });
		const g = wrap('kit:boat-capsized', p);
		// Baked the right way up, so turn it over about its own length and settle it in the mud.
		(g.children[0] as Mesh).geometry.rotateZ(Math.PI + 0.1).translate(0, 0.2, 0);
		return g;
	}
	addHull(p);
	addPosts(p, 0.06);
	// The lining stays above the ground the boat is drawn up on.
	const lining = (t: number, k: number, sx: number): Point => {
		const [x, y, z] = hullAt(t, k, sx, k ? -0.02 : 0);
		return [x, Math.max(y, 0.035), z];
	};
	const inner = new Faces();
	const rim = new Faces();
	for (let i = 0; i < STATIONS; i++) {
		const [a, b] = [at(i), at(i + 1)];
		const z = ((a + b) / 2) * HALF;
		for (const sx of [-1, 1]) {
			for (const [lo, hi] of [[0, 0.45], [0.45, 1]] as const) inner.outward(lining(a, lo, sx), lining(b, lo, sx), lining(b, hi, sx), lining(a, hi, sx), [sx * 2, -1.5, z]);
			const lift = (q: Point, y: number): Point => [q[0], q[1] + y, q[2]];
			const [ia, ib, oa, ob] = [hullAt(a, 1, sx, -0.045), hullAt(b, 1, sx, -0.045), hullAt(a, 1, sx, 0.045), hullAt(b, 1, sx, 0.045)];
			const mid: Point = [(ia[0] + oa[0] + ib[0] + ob[0]) / 4, ia[1], z];
			rim.outward(lift(ia, 0.05), lift(ib, 0.05), lift(ob, 0.05), lift(oa, 0.05), mid);
			rim.outward(lift(oa, 0.05), lift(ob, 0.05), lift(ob, -0.03), lift(oa, -0.03), mid);
			rim.outward(lift(ia, 0.05), lift(ib, 0.05), lift(ib, -0.03), lift(ia, -0.03), mid);
		}
	}
	p.add(inner.build(), { color: 0x3a2416, top: 0x6a4428 });
	p.add(rim.build(), { color: 0x9a6a40, top: 0xb88a58 });
	for (const t of [-0.62, -0.38, -0.12, 0.14, 0.4, 0.64]) {
		for (const sx of [-1, 1]) {
			p.add(tapered([hullAt(t, 0.05, sx, -0.04), hullAt(t, 0.4, sx, -0.04), hullAt(t, 0.98, sx, -0.04)], 0.032, 0.028, 3, 4), { color: PALETTE.timber, top: 0xa87a4a });
		}
	}
	for (const x of [-0.17, 0, 0.17]) p.add(board(p.rng, 1.7, 0.03, 0.14, 0.08), { color: 0x5a3a22, top: PALETTE.timber, at: [x, 0.09, 0], rot: [0, Math.PI / 2, 0] });
	for (const [z, w, wide] of [[0.62, 0.94, 0.22], [-0.12, 1.1, 0.26], [-0.86, 0.8, 0.24]] as const) {
		p.add(board(p.rng, w, 0.05, wide, 0.01), { color: 0x8a5a36, top: 0xb88a58, at: [0, 0.26, z] });
		for (const sx of [-1, 1]) p.add(block(p.rng, 0.07, 0.14, wide * 0.7, 0.02), { color: PALETTE.timberDark, top: PALETTE.timber, at: [sx * (w / 2 - 0.05), 0.24, z] });
	}
	// Rowlocks, oars laid in, and the painter coiled in the bow.
	for (const sx of [-1, 1]) for (const dz of [-0.05, 0.05]) p.add(new CylinderGeometry(0.016, 0.02, 0.13, 4), { color: PALETTE.iron, at: [sx * 0.56, 0.42, 0.22 + dz] });
	const laid = [[-1, [-0.2, 0.3, -0.25], [Math.PI / 2, 0.1, 0]], [1, [0.2, 0.3, -0.2], [Math.PI / 2, -0.08, 0]]] as const;
	if (!loose) for (const [, at, rot] of laid) addOar(p, [...at], [...rot]);
	for (let i = 0; i < 2; i++) p.add(new TorusGeometry(0.13 - i * 0.03, 0.026, 4, 8), { color: 0x9a7a4a, top: RIVER.rope, at: [0.02, 0.15 + i * 0.045, 0.98], rot: [Math.PI / 2, 0, i * 0.4] });
	const g = wrap('kit:boat', p);
	if (loose)
		for (const [side, at, rot] of laid) {
			const one = parts(seed + side);
			addOar(one, [0, COLLAR, 0], [0, 0, 0]);
			// The end that's held is worn pale, so it shows against the dark of the hull.
			one.add(new CylinderGeometry(0.027, 0.03, 0.32, 6), { color: 0xc89a62, top: 0xf0cc90, at: [0, -0.3, 0] });
			const oar = wrap(`oar:${side}`, one);
			oar.rotation.set(rot[0], rot[1], rot[2], 'YXZ');
			oar.position.set(0, -COLLAR, 0).applyEuler(oar.rotation).add({ x: at[0], y: at[1], z: at[2] });
			// Stout enough to be seen from where the camera is.
			oar.scale.set(1.5, 1, 1.5);
			g.add(oar);
		}
	return g;
}

import type { Group } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addStone, hewn, soup } from './carve';
import type { Footprint } from './nature';
import { Parts } from './parts';
import { piece } from './piece';

type V3 = [number, number, number];

/** What a fire leaves of a tent: the canvas flat on the ground, scorched and holed, over its snapped and charred poles. */
export function burntTent({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const [hw, hd] = [w / 2, d / 2];
	// Soot under it all, seen through the holes.
	const rim = Array.from({ length: 20 }, (_, i): V3 => {
		const a = (i / 20) * Math.PI * 2;
		// A rounded oblong, near the block's own edge.
		const k = 1 / Math.pow(Math.abs(Math.sin(a)) ** 4 + Math.abs(Math.cos(a)) ** 4, 0.25);
		const out = k * (0.97 + rng.next() * 0.07);
		return [Math.sin(a) * hw * out, 0.012, Math.cos(a) * hd * out];
	});
	p.add(soup(rim.flatMap((q, i) => [0, 0.012, 0, ...q, ...rim[(i + 1) % 20]!])), { color: 0x1c1612, tint: 0.12 });

	// The canvas: slumped over the ridge pole, creased, its hem ragged.
	const [cols, rows] = [11, 8];
	const pole = (x: number) => 0.12 * hd * Math.sin(x * 1.7 + seed);
	const grid = Array.from({ length: rows + 1 }, (_, j) =>
		Array.from({ length: cols + 1 }, (_, i): V3 => {
			const [u, v] = [(i / cols) * 2 - 1, (j / rows) * 2 - 1];
			const edge = i === 0 || j === 0 || i === cols || j === rows;
			const x = u * hw * (edge ? 0.86 + rng.next() * 0.1 : 0.93) + (rng.next() - 0.5) * 0.05;
			const z = v * hd * (edge ? 0.84 + rng.next() * 0.1 : 0.92) + (rng.next() - 0.5) * 0.05;
			const drape = Math.max(0, 1 - Math.abs(z - pole(x)) / (hd * 0.62));
			const crease = 0.5 + 0.5 * Math.sin(x * 9 + z * 5 + seed);
			return [x, edge ? 0.025 : 0.035 + h * (0.62 * drape ** 1.4 + 0.16 * crease), z];
		}),
	);
	const holes = [[0.3, 0.3, 0.2], [-0.45, -0.28, 0.17], [-0.2, 0.62, 0.13], [0.72, -0.5, 0.15]] as const;
	const tones: number[][] = [[], [], []];
	for (let j = 0; j < rows; j++) {
		for (let i = 0; i < cols; i++) {
			const [a, b, c, e] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!];
			for (const t of [[a, c, b], [a, e, c]] as const) {
				const [mx, mz] = [(t[0][0] + t[1][0] + t[2][0]) / 3 / hw, (t[0][2] + t[1][2] + t[2][2]) / 3 / hd];
				const near = Math.min(...holes.map(([x, z, r]) => Math.hypot(mx - x, mz - z) - r));
				if (near < 0) continue;
				// Black where it burned through and along the hem, then brown, then what's left of the cloth.
				const burn = Math.min(near, 0.98 - Math.max(Math.abs(mx), Math.abs(mz)));
				tones[burn < 0.06 ? 0 : burn < 0.15 ? 1 : 2]!.push(...t[0], ...t[1], ...t[2]);
			}
		}
	}
	for (const [i, [color, top]] of ([[0x241a14, 0x3e2e22], [0x6e5238, 0x94744e], [0xb89c70, 0xe4d0a4]] as const).entries()) {
		if (tones[i]!.length) p.add(soup(tones[i]!), { color, top, tint: 0.09 });
	}

	const CHAR = { color: 0x14100e, top: 0x4c423a, tint: 0.16 };
	const stick = (from: V3, to: V3, thick: number, thin = thick * 0.7): void => {
		const mid: V3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.012, (from[2] + to[2]) / 2 + 0.015];
		p.add(tapered([from, mid, to], thick, thin, 3, 5), CHAR);
		// Pale splinters where it snapped.
		p.add(tapered([to, [to[0] + (to[0] - mid[0]) * 0.12, to[1] + 0.03, to[2] + (to[2] - mid[2]) * 0.12]], thin * 0.8, 0.003, 1, 4), { color: 0x8a6a4a, top: 0xb08a5c });
	};
	// The ridge pole, in two, and the crossed pairs that held it, down at either end.
	stick([-hw * 0.95, h * 0.55, pole(-hw)], [-0.08, h * 0.92, pole(0) - 0.03], 0.045);
	stick([hw * 0.95, h * 0.45, pole(hw)], [0.1, h * 0.72, pole(0) + 0.08], 0.045);
	for (const s of [-1, 1]) {
		stick([s * hw * 0.92, 0.05, -hd * 0.86], [s * hw * 0.62, h * 0.98, hd * 0.3], 0.042);
		stick([s * hw * 0.68, 0.05, hd * 0.88], [s * hw * 0.88, h * 1.05, -hd * 0.12], 0.042);
	}
	// Coals, still warm.
	for (const [i, [x, z]] of holes.entries()) {
		for (const k of [0, 1]) {
			const s = 0.07 + rng.next() * 0.03;
			addStone(p, hewn(rng, { w: s * 1.5, d: s, h: s * 0.8, sides: 5, shoulders: 1, chips: 0 }), { color: (i + k) % 2 ? 0x2a2420 : PALETTE.ember, top: (i + k) % 2 ? 0x8a8278 : 0xffb850, at: [x * hw + (k ? 0.07 : -0.05), 0.014, z * hd + (k ? 0.04 : -0.03)] });
		}
	}
	return piece('kit:burnt-tent', p);
}

/** A cap's skin from rim to crown: radius and height as shares of its own. */
const CAP = [[1, 0], [0.97, 0.3], [0.78, 0.68], [0.44, 0.93]] as const;
const CAP_SIDES = 13;

/**
 * A toadstool the fire brought down: its cap split and tipped in the soot, pale where it broke, beside the
 * charred stub it fell from. It lies as low as its block, which the heir steps over, so shape and colour carry it.
 */
export function burntToadstool({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const r = Math.min(w, d) / 2;
	const soot = Array.from({ length: 12 }, (_, i): V3 => {
		const out = r * (0.92 + rng.next() * 0.12);
		return [Math.sin((i / 12) * Math.PI * 2) * out, 0.012, Math.cos((i / 12) * Math.PI * 2) * out];
	});
	p.add(soup(soot.flatMap((q, i) => [0, 0.012, 0, ...q, ...soot[(i + 1) % 12]!])), { color: 0x1c1612, tint: 0.12 });

	// Which way it fell: the cap one way, its stub the other.
	const fell = seed * 2.4 + rng.next() * 0.6;
	const [fx, fz] = [Math.sin(fell), Math.cos(fell)];
	const cap = r * 0.7;
	const rise = h * 0.72;
	const rim = Array.from({ length: CAP_SIDES }, () => 0.92 + rng.next() * 0.1);
	/** Slots `from` to `to` of the cap, set down `out` from the middle and tipped up by `tip` towards the stub. */
	const slab = (from: number, to: number, out: number, tip: number): void => {
		const set = (x: number, y: number, z: number): V3 => [x + fx * out, 0.014 + y + Math.max(0, cap - (x * fx + z * fz)) * tip, z + fz * out];
		const skin = (k: number, j: number, lift = 0): V3 => {
			const i = k % CAP_SIDES;
			const a = fell + (i / CAP_SIDES) * Math.PI * 2;
			const [rad, y] = CAP[j]!;
			const q = cap * rad * rim[i]!;
			return set(Math.sin(a) * q, rise * y + lift, Math.cos(a) * q);
		};
		const crown = set(0, rise, 0);
		for (let j = 0; j < CAP.length; j++) {
			const tris: number[] = [];
			for (let k = from; k < to; k++) {
				if (j === CAP.length - 1) tris.push(...skin(k, j), ...skin(k + 1, j), ...crown);
				else tris.push(...skin(k, j), ...skin(k + 1, j), ...skin(k + 1, j + 1), ...skin(k, j), ...skin(k + 1, j + 1), ...skin(k, j + 1));
			}
			// Black at the rim, its red dulled above.
			p.add(soup(tris), { color: [0x2a1814, 0x5a2a20, 0x7e3a2a, 0x8e4632][j]!, top: [0x4e2620, 0x7e3a2a, 0x93482f, 0x9c5038][j]!, tint: 0.14 });
		}
		// The broken faces, pale flesh inside.
		const flesh: number[] = [];
		const foot = set(0, 0, 0);
		for (let j = 0; j < CAP.length; j++) {
			const next = (k: number): V3 => (j === CAP.length - 1 ? crown : skin(k, j + 1));
			flesh.push(...foot, ...skin(from, j), ...next(from), ...foot, ...next(to), ...skin(to, j));
		}
		p.add(soup(flesh), { color: 0x9a8870, top: 0xd8c8a8, tint: 0.08 });
		// What is left of its spots, singed grey.
		for (let k = from + 1; k + 1 < to; k += 3) {
			const [a, b, c, e] = [skin(k, 1, 0.006), skin(k + 1, 1, 0.006), skin(k + 1, 2, 0.006), skin(k, 2, 0.006)];
			const mix = (u: number, v: number): V3 => [0, 1, 2].map((n) => (a[n]! * (1 - u) + b[n]! * u) * (1 - v) + (e[n]! * (1 - u) + c[n]! * u) * v) as V3;
			const spot = [mix(0.1, 0.5), mix(0.5, 0.05), mix(0.9, 0.5), mix(0.5, 0.95)];
			p.add(soup([...spot[0]!, ...spot[1]!, ...spot[2]!, ...spot[0]!, ...spot[2]!, ...spot[3]!]), { color: 0xa89a84, top: 0xc8baa0, tint: 0.05 });
		}
	};
	slab(2, CAP_SIDES - 1, r * 0.16, 0.12);
	slab(CAP_SIDES - 1, CAP_SIDES + 2, r * 0.34, 0);

	// The stub, snapped off ragged, its heart paler than its skin.
	const [sx, sz] = [-fx * r * 0.7, -fz * r * 0.7];
	const lip = Array.from({ length: 7 }, (_, i) => h * (0.6 + (i % 2) * 0.2 + rng.next() * 0.15));
	const stub = (i: number, rad: number, y: number): V3 => [sx + Math.sin((i / 7) * Math.PI * 2) * rad, y, sz + Math.cos((i / 7) * Math.PI * 2) * rad];
	const bark: number[] = [];
	const heart: number[] = [];
	for (let i = 0; i < 7; i++) {
		const n = (i + 1) % 7;
		const [a, b, c, e] = [stub(i, r * 0.27, 0), stub(n, r * 0.27, 0), stub(n, r * 0.19, lip[n]!), stub(i, r * 0.19, lip[i]!)];
		bark.push(...a, ...b, ...c, ...a, ...c, ...e);
		heart.push(...e, ...c, sx, h * 0.5, sz);
	}
	p.add(soup(bark), { color: 0x14100e, top: 0x4a4038, tint: 0.14 });
	p.add(soup(heart), { color: 0x7a6c5a, top: 0xa89880, tint: 0.08 });
	for (const turn of [1.5, -1.4]) {
		const [x, z] = [Math.sin(fell + turn) * r * 0.82, Math.cos(fell + turn) * r * 0.82];
		p.add(soup([x - 0.026, 0.014, z + 0.018, x + 0.026, 0.014, z + 0.018, x, 0.045, z, x + 0.026, 0.014, z + 0.018, x, 0.014, z - 0.026, x, 0.045, z, x, 0.014, z - 0.026, x - 0.026, 0.014, z + 0.018, x, 0.045, z]), { color: PALETTE.ember, top: 0xffc060 });
	}
	return piece('kit:toadstool-burnt', p);
}

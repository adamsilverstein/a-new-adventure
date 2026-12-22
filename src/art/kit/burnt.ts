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

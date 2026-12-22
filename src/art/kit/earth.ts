import { Matrix4, PlaneGeometry, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { tapered } from '../creatures/shapes';
import { addStone, hewn, soup } from './carve';
import type { Parts } from './parts';

/** Bands of a pit's earth: how far down each starts, metres, and its colour there. Black well before the bottom, so a pit reads as a drop. */
const EARTH = [[0, 0x4e3723], [0.12, 0x3d2a1b], [0.34, 0x2e1f14], [0.75, 0x150e09], [1.4, 0x050404]] as const;

/**
 * One earth wall of a pit, its face towards local +z: hacked-out soil in darkening bands, with stones
 * set in it and roots hanging out where `dressed`. Nothing reaches back past the wall's own plane.
 */
export function addEarthWall(p: Parts, len: number, depth: number, at: [number, number, number], ry: number, dressed: boolean): void {
	const { rng } = p;
	if (!dressed) {
		p.add(new PlaneGeometry(len, depth, Math.max(1, Math.round(len)), 2).translate(0, -depth / 2, 0), { color: 0x050404, top: PALETTE.barkDark, at, rot: [0, ry, 0], tint: 0.04 });
		return;
	}
	const cols = Math.max(2, Math.round(len / 0.6));
	const levels = [...EARTH.filter(([y]) => y < depth - 0.05), [depth, EARTH.at(-1)![1]] as const];
	const grid = levels.map(([y], j) =>
		Array.from({ length: cols + 1 }, (_, i): [number, number, number] => {
			const edge = i === 0 || i === cols;
			// The lip runs true, where it meets the floor; below it the soil bulges and slumps.
			const free = j > 0 && j < levels.length - 1;
			return [-len / 2 + ((i + (edge || !free ? 0 : (rng.next() - 0.5) * 0.6)) / cols) * len, -(y + (free ? (rng.next() - 0.5) * 0.07 : 0)), edge || !free ? 0 : rng.next() * 0.11];
		}),
	);
	for (let j = 0; j < levels.length - 1; j++) {
		const tris: number[] = [];
		for (let i = 0; i < cols; i++) {
			const [a, b, c, d] = [grid[j + 1]![i]!, grid[j + 1]![i + 1]!, grid[j]![i + 1]!, grid[j]![i]!];
			if ((i + j) % 2) tris.push(...a, ...b, ...c, ...a, ...c, ...d);
			else tris.push(...a, ...b, ...d, ...b, ...c, ...d);
		}
		p.add(soup(tris), { color: levels[j + 1]![1], top: levels[j]![1], at, rot: [0, ry, 0], tint: 0.12 });
	}
	const face = new Matrix4().makeRotationY(ry).setPosition(...at);
	const put = (x: number, y: number, z = 0): [number, number, number] => new Vector3(x, y, z).applyMatrix4(face).toArray();
	const spots = Math.max(1, Math.round(len / 1.2));
	for (let i = 0; i < spots; i++) {
		const x = -len / 2 + ((i + 0.2 + rng.next() * 0.6) / spots) * len;
		if (rng.next() < 0.5) {
			// Below the lip, which stays a clean edge to judge a jump by.
			const s = 0.13 + rng.next() ** 2 * 0.32;
			const y = -0.24 - rng.next() * Math.min(0.6, depth * 0.35);
			const stone = hewn(rng, { w: s * 1.5, d: 0.36, h: s, sides: 6, shoulders: 3, chips: 0 }).cut(new Vector3(0, 0, -1), 0);
			const dim = 1 + y;
			addStone(p, stone, { color: dim > 0.55 ? 0x332c26 : 0x241e1a, top: dim > 0.55 ? 0x5a5048 : 0x3c342e, at: put(Math.max(-len / 2 + s, Math.min(len / 2 - s, x)), y - s / 2), rot: [0, ry, 0] }, (n) => n.z < -0.1);
		} else {
			for (let k = 0; k < 2; k++) {
				const x0 = Math.max(-len / 2 + 0.2, Math.min(len / 2 - 0.2, x + k * 0.13));
				const fall = 0.25 + rng.next() * 0.3;
				const sway = (rng.next() - 0.5) * 0.3;
				const root = tapered([[x0, -0.12, 0.034], [x0 + sway * 0.4, -0.16 - fall * 0.3, 0.12], [x0 + sway, -0.14 - fall, 0.09 + rng.next() * 0.06]], 0.028, 0.006, 3, 4);
				p.add(root, { color: 0x3a2818, top: 0x6e4e32, at, rot: [0, ry, 0] });
			}
		}
	}
}

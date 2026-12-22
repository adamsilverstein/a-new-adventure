import { type Group } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addMossCap, addStone, addTuft, hewn } from './carve';
import { addClump } from './foliage';
import type { Footprint } from './nature';
import { Parts } from './parts';
import { piece } from './piece';
import { addStub, lie } from './timber';

type V3 = [number, number, number];

/** The two ends of a tree the wind threw over. Its trunk is `log`. */

/** The roots, torn up with the earth still packed between them. */
export function rootBall({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const earth = hewn(rng, { w: w * 0.8, d: d * 0.8, h: h * 0.82, sides: 8, taper: 0.3, shoulders: 5, shoulder: 0.82, slant: 0.3, chip: 0.07 });
	addStone(p, earth, { color: 0x33241a, top: 0x6e5036, tint: 0.16 });
	addMossCap(p, earth, { x: -w * 0.08, z: -d * 0.05, rx: w * 0.24, rz: d * 0.2, thick: 0.045, drop: 0.2 });
	// Roots grip the ball and writhe out past it, thick below and whippy at the ends.
	const count = 13;
	for (let i = 0; i < count; i++) {
		const a = ((i + (rng.next() - 0.5) * 0.5) / count) * Math.PI * 2;
		const high = i % 3 === 0 ? 0.98 : i % 3 === 1 ? 0.62 : 0.3;
		const curl = (rng.next() - 0.5) * 0.7;
		const spot = (out: number, y: number, turn = 0): V3 => [Math.sin(a + turn) * (w / 2) * out, h * y, Math.cos(a + turn) * (d / 2) * out];
		const thick = 0.05 + rng.next() * 0.035;
		p.add(tapered([spot(0.3, high * 0.8), spot(0.74, high * 0.86, curl * 0.3), spot(0.92, high, curl * 0.7), spot(1.06, high * (0.72 + rng.next() * 0.4), curl)], thick, 0.012, 5, 5), { color: PALETTE.barkDark, top: 0x8a6040, tint: 0.14 });
		if (i % 2) p.add(tapered([spot(0.84, high * 0.92, curl * 0.5), spot(1, high * 0.7, curl * 0.2), spot(1.04, high * 0.42, curl * 0.1)], thick * 0.5, 0.008, 3, 4), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.14 });
	}
	// Stones it pulled up with it.
	for (let i = 0; i < 6; i++) {
		const a = i * 1.1 + rng.next() * 0.5;
		const s = 0.13 + rng.next() * 0.1;
		addStone(p, hewn(rng, { w: s * 1.5, d: s * 1.2, h: s, sides: 5, shoulders: 2, chips: 0.3 }), { color: PALETTE.stoneDark, top: 0xa09684, at: [Math.sin(a) * w * 0.4, i % 2 ? 0 : h * 0.36, Math.cos(a) * d * 0.4], rot: [0, a, i % 2 ? 0 : 0.4] });
		if (i % 2) addTuft(p, Math.sin(a + 0.4) * w * 0.46, Math.cos(a + 0.4) * d * 0.46, 0.22, 4);
	}
	return piece('kit:root-ball', p);
}

/** Its crown: boughs broken under the fall, their leaves going brown. They spread to the front from the trunk behind. */
export function fallenCrown({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const from: V3 = [-w * 0.3, h * 0.45, -d * 0.56];
	const tips: V3[] = [[-w * 0.36, h * 0.35, d * 0.34], [w * 0.05, h * 0.75, d * 0.3], [w * 0.4, h * 0.3, d * 0.16], [w * 0.34, h * 0.7, -d * 0.28]];
	tips.forEach((tip, i) => {
		const mid: V3 = [(from[0] + tip[0]) / 2 + (rng.next() - 0.5) * 0.15, h * (0.55 + rng.next() * 0.2), (from[2] + tip[2]) / 2];
		p.add(tapered([from, mid, tip], 0.085 - i * 0.008, 0.022, 5, 6), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12 });
		const twig: V3 = [tip[0] + (tip[0] > 0 ? 0.1 : -0.08), Math.min(h, tip[1] + 0.2), tip[2] + 0.06];
		p.add(tapered([mid, [(mid[0] + twig[0]) / 2, h * 0.8, (mid[2] + twig[2]) / 2], twig], 0.035, 0.008, 3, 4), { color: PALETTE.barkDark, top: PALETTE.bark });
		const s = 0.27 + rng.next() * 0.07;
		addClump(p, [tip[0] * 0.92, Math.max(s * 0.55, tip[1] * 0.72), tip[2] * 0.92], { size: [s * 1.15, s * 0.8, s], core: 0x3a3a1c, low: i % 2 ? 0x6e6a2a : 0x4c6a2a, high: i % 2 ? 0xc09a44 : 0x9aa444, leaves: 18 });
	});
	// One bough snapped clean off, its pale wood showing.
	addStub(p, lie([-w * 0.05, h * 0.5, -d * 0.4], [0.35, 0, -0.5]), 0.07, 0.34);
	return piece('kit:fallen-crown', p);
}

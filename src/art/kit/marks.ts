import { Rng } from '@core/rng';
import type { BufferGeometry } from 'three';
import { soup } from './carve';

/** Marks cut into things: geometry only, since the caller's material says whether they are dark, glowing or colour-safe. */

type V2 = readonly [number, number];
type V3 = [number, number, number];

/**
 * A crack along `points` in the xy plane, seen from both sides: ragged, widest in the middle and
 * running out to nothing, with splinters forking off it. `depth` is its thickness about z = 0.
 */
export function crackShape(points: readonly V2[], width: number, depth: number, seed = 1): BufferGeometry {
	const rng = new Rng(seed);
	const line: { x: number; y: number; dx: number; dy: number }[] = [];
	for (let i = 1; i < points.length; i++) {
		const [x0, y0] = points[i - 1]!;
		const [x1, y1] = points[i]!;
		const l = Math.hypot(x1 - x0, y1 - y0) || 1;
		const [dx, dy] = [(x1 - x0) / l, (y1 - y0) / l];
		const steps = Math.max(2, Math.min(5, Math.round(l / (width * 2.5))));
		for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
			const t = k / steps;
			// Corners stay put, so the crack goes where it was asked to.
			const off = k === 0 || k === steps ? 0 : (rng.next() - 0.5) * width * 0.9;
			line.push({ x: x0 + (x1 - x0) * t - dy * off, y: y0 + (y1 - y0) * t + dx * off, dx, dy });
		}
	}
	const n = line.length - 1;
	const rail = line.map(({ x, y, dx, dy }, i) => {
		const t = i / n;
		const half = i === 0 || i === n ? width * 0.04 : (width / 2) * (0.55 + 0.6 * Math.sin(t * Math.PI)) * (0.75 + rng.next() * 0.5);
		return { l: [x - dy * half, y + dx * half] as V2, r: [x + dy * half, y - dx * half] as V2 };
	});
	const tris: number[] = [];
	const z = depth / 2;
	const poly = (...ring: V2[]): void => {
		// Counter-clockwise from the front, whichever way it was given.
		const area = ring.reduce((s, [x, y], i) => s + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y, 0);
		const r = area < 0 ? [...ring].reverse() : ring;
		for (let i = 1; i + 1 < r.length; i++) {
			tris.push(...r[0]!, z, ...r[i]!, z, ...r[i + 1]!, z);
			tris.push(...r[0]!, -z, ...r[i + 1]!, -z, ...r[i]!, -z);
		}
	};
	const wall = (a: V2, b: V2): void => void tris.push(...a, z, ...a, -z, ...b, -z, ...a, z, ...b, -z, ...b, z);
	for (let i = 0; i < n; i++) {
		const [a, b] = [rail[i]!, rail[i + 1]!];
		poly(a.r, b.r, b.l, a.l);
		// The line runs away from us with its left on the left.
		wall(a.l, b.l);
		wall(b.r, a.r);
		if (i % 2 === 0 || i === n - 1) continue;
		// A splinter off alternate sides.
		const side = i % 4 === 1 ? 1 : -1;
		const { x, y, dx, dy } = line[i]!;
		const long = width * (1.1 + rng.next() * 0.9);
		const tip: V2 = [x + dx * long * 0.7 - dy * side * long, y + dy * long * 0.7 + dx * side * long];
		const from = side > 0 ? a.l : a.r;
		poly(from, [from[0] + dx * width * 0.45, from[1] + dy * width * 0.45], tip);
	}
	return shaded(tris);
}

/**
 * A carved rune facing +z: a bevelled ring notched at the quarters round a pointed stave. `r` is
 * the ring's radius, `wide` its band, `tall` the stave's height.
 */
export function runeShape(r: number, wide: number, tall: number): BufferGeometry {
	const tris: number[] = [];
	const tri = (a: V3, b: V3, c: V3): void => void tris.push(...a, ...b, ...c);
	const quad = (a: V3, b: V3, c: V3, d: V3): void => (tri(a, b, c), tri(a, c, d));
	const sides = 24;
	const at = (k: number, rad: number, z: number): V3 => [Math.sin((k / sides) * Math.PI * 2) * rad, Math.cos((k / sides) * Math.PI * 2) * rad, z];
	for (let k = 0; k < sides; k++) {
		// Two faces rising to a ridge, clockwise round the ring.
		quad(at(k, r + wide, -wide), at(k, r, wide * 0.7), at(k + 1, r, wide * 0.7), at(k + 1, r + wide, -wide));
		quad(at(k, r, wide * 0.7), at(k, r - wide, -wide), at(k + 1, r - wide, -wide), at(k + 1, r, wide * 0.7));
	}
	/** A four-sided point lying flat: a lozenge about (x, y), `a` along its heading and `b` across. */
	const lozenge = (x: number, y: number, a: number, b: number, turn: number): void => {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const spot = (u: number, v: number): V3 => [x + u * s + v * c, y + u * c - v * s, -wide];
		const ring = [spot(a, 0), spot(0, b), spot(-a, 0), spot(0, -b)];
		ring.forEach((q, i) => tri([x, y, wide * 1.1], ring[(i + 1) % 4]!, q));
	};
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
		lozenge(Math.sin(a) * r, Math.cos(a) * r, wide * 2.1, wide * 1.2, a);
	}
	lozenge(0, 0, tall / 2, wide * 1.15, 0);
	// Two barbs lean off the stave, as on the forest seal's inscription.
	for (const s of [-1, 1]) lozenge(s * tall * 0.15, tall * 0.12, tall * 0.17, wide * 0.6, s * 0.9);
	return shaded(tris);
}

function shaded(tris: number[]): BufferGeometry {
	const g = soup(tris);
	g.computeVertexNormals();
	return g;
}

import type { Group } from 'three';
import { PALETTE } from '../palette';
import { addStone, addTuft, hewn, soup } from './carve';
import { shade } from './joinery';
import type { Footprint } from './nature';
import { charred, Parts } from './parts';
import { piece } from './piece';
import { addToadstool } from './timber';

type V3 = [number, number, number];

const TAU = Math.PI * 2;
/** Cap colours round a ring: two reds to every amber. */
const CAPS = [PALETTE.mushroom, 0xb8452f, 0xc98a3c];
/** The cap from its rolled rim to its crown: radius and height as shares of the cap's own. */
const DOME = [[0.93, -0.1], [1, 0.03], [0.96, 0.2], [0.82, 0.5], [0.58, 0.77], [0.3, 0.94]] as const;
const SIDES = 14;

/**
 * A toadstool big enough to walk round, filling its footprint: a bulbous stem with a torn skirt, a
 * gilled cap with raised spots, and young ones at its foot. Burnt, a charred stem under a broken cap: it
 * stands above its block, or it would read as ash from the camera.
 */
export function toadstool({ w, d, h, seed = 1, burnt = false }: Footprint): Group {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	const { rng } = p;
	const color = burnt ? 0x6a3428 : CAPS[seed % CAPS.length]!;
	const r = Math.min(w, d) * 0.5;
	const high = burnt ? Math.max(h, r * 2.1) : h;
	const rise = Math.min(high * 0.44, r * (burnt ? 0.6 : 0.72));
	const tall = high - rise;
	/** A burnt cap has shrunk, so its stem shows from above. */
	const cap = burnt ? r * 0.76 : r;
	const lean = (rng.next() - 0.5) * r * (burnt ? 0.7 : 0.24);
	const slip = (rng.next() - 0.5) * r * 0.16;
	const rim = Array.from({ length: SIDES }, () => ({ out: 0.93 + rng.next() * 0.07, sag: (rng.next() - 0.5) * 0.12 }));

	// The stem swells at the foot and leans a little under its cap.
	const ring = (sides: number, k: number, rad: number, y: number): V3 => {
		const a = ((k % sides) / sides) * TAU;
		const t = Math.min(1, y / tall);
		return [Math.sin(a) * rad + lean * t, y, Math.cos(a) * rad + slip * t];
	};
	const band = (sides: number, r0: number, y0: number, r1: number, y1: number, look: { color: number; top?: number; tint?: number; keep?: boolean }): void => {
		const tris: number[] = [];
		for (let k = 0; k < sides; k++) {
			const [a, b, c, e] = [ring(sides, k, r0, y0), ring(sides, k + 1, r0, y0), ring(sides, k + 1, r1, y1), ring(sides, k, r1, y1)];
			tris.push(...a, ...b, ...c, ...a, ...c, ...e);
		}
		p.add(soup(tris), look);
	};
	const stem = r * 0.3;
	band(9, stem * 1.25, -0.02, stem * 1.45, tall * 0.16, burnt ? { color: 0x1a1512, top: 0x2e2620, keep: true } : { color: 0xb8a47c, top: 0xd8c8a4 });
	band(9, stem * 1.45, tall * 0.16, stem, tall * 0.42, burnt ? { color: 0x2e2620, top: 0x6e6256, tint: 0.12, keep: true } : { color: 0xd8c8a4, top: 0xece0c2, tint: 0.09 });
	band(9, stem, tall * 0.42, stem * 0.86, tall * 1.02, burnt ? { color: 0x6e6256, top: 0xb0a490, tint: 0.12, keep: true } : { color: 0xe2d4b2, top: 0xf6eed6, tint: 0.09 });
	if (!burnt) {
		// The veil's torn skirt.
		const tris: number[] = [];
		for (let k = 0; k < 9; k++) {
			const hem = tall * (0.52 + (k % 2) * 0.07);
			const next = tall * (0.52 + ((k + 1) % 9 % 2) * 0.07);
			const [a, b, c, e] = [ring(9, k, stem * 1.5, hem), ring(9, k + 1, stem * 1.5, next), ring(9, k + 1, stem * 0.85, tall * 0.76), ring(9, k, stem * 0.85, tall * 0.76)];
			tris.push(...a, ...b, ...c, ...a, ...c, ...e);
		}
		p.add(soup(tris), { color: 0xd0bd92, top: 0xf6eed6, tint: 0.08 });
	}

	/** A point of the cap's skin: `k` sides round, `j` along the dome. */
	const skin = (k: number, j: number): V3 => {
		const i = ((k % SIDES) + SIDES) % SIDES;
		const a = (i / SIDES) * TAU;
		const [rad, y] = DOME[j]!;
		const edge = Math.max(0, rad - 0.3) / 0.7;
		const out = cap * rad * (1 - (1 - rim[i]!.out) * edge);
		return [Math.sin(a) * out + lean, tall + rise * (y * 0.98 + rim[i]!.sag * edge), Math.cos(a) * out + slip];
	};
	const crown: V3 = [lean, tall + rise, slip];
	// Fire splits a cap: a wedge of it is gone.
	const gone = (k: number) => burnt && ((k + seed * 5) % SIDES < 3);
	for (let j = 0; j < DOME.length; j++) {
		const tris: number[] = [];
		for (let k = 0; k < SIDES; k++) {
			if (gone(k)) continue;
			if (j === DOME.length - 1) tris.push(...skin(k, j), ...skin(k + 1, j), ...crown);
			else tris.push(...skin(k, j), ...skin(k + 1, j), ...skin(k + 1, j + 1), ...skin(k, j), ...skin(k + 1, j + 1), ...skin(k, j + 1));
		}
		p.add(soup(tris), { color: j === 0 ? 0xe8d4a8 : shade(color, 0.66 + j * 0.08), top: j === 0 ? shade(color, 0.7) : shade(color, 0.76 + j * 0.08), tint: burnt ? 0.2 : 0.08, keep: burnt });
	}
	// Gills: ridges running in from the rim to the stem.
	const gills: number[] = [];
	const inner = (k: number): V3 => {
		const a = (k / SIDES) * TAU;
		return [Math.sin(a) * stem * 0.8 + lean, tall + rise * 0.06, Math.cos(a) * stem * 0.8 + slip];
	};
	for (let k = 0; k < SIDES; k++) {
		if (gone(k)) continue;
		const [a, b, c, e] = [skin(k, 0), skin(k + 1, 0), inner(k + 1), inner(k)];
		const fold: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + rise * 0.12, (a[2] + b[2]) / 2];
		gills.push(...a, ...e, ...fold, ...fold, ...e, ...c, ...fold, ...c, ...b);
	}
	p.add(soup(gills), { color: burnt ? 0x8a7a68 : 0xa88c5c, top: burnt ? 0xc0b09a : 0xf0e2bc, tint: 0.1, keep: burnt });

	if (!burnt) {
		// Scabs of the veil left on the cap, biggest near the crown.
		const at = (k: number, j: number, f: number): V3 => {
			const [a, b] = [skin(k, j), skin(k, j + 1)];
			return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
		};
		for (const [k, j, f, size] of [[0, 4, 0.9, 0.15], [5, 4, 0.2, 0.13], [10, 4, 0.1, 0.14], [2, 3, 0.2, 0.12], [8, 3, 0.4, 0.1], [12, 2, 0.8, 0.11], [6, 2, 0.4, 0.09], [3, 1, 0.8, 0.08], [10, 2, 0.1, 0.08]] as const) {
			const spin = k + (seed % 3);
			const c = at(spin, j, f);
			// Out from the middle of the cap, flattened to its height.
			const n: V3 = [(c[0] - lean) / (r * r), (c[1] - tall) / (rise * rise), (c[2] - slip) / (r * r)];
			const l = Math.hypot(...n);
			const [nx, ny, nz] = [n[0] / l, n[1] / l, n[2] / l];
			const flat = Math.hypot(nx, nz) || 1;
			const u: V3 = flat < 1e-3 ? [1, 0, 0] : [nz / flat, 0, -nx / flat];
			const v: V3 = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
			const s = r * size * (0.85 + rng.next() * 0.3);
			const spot = (i: number, k2: number, up: number): V3 => {
				const a = (i / 6) * TAU;
				const [x, y] = [Math.cos(a) * s * k2, Math.sin(a) * s * k2];
				return [c[0] + u[0] * x + v[0] * y + nx * up, c[1] + u[1] * x + v[1] * y + ny * up, c[2] + u[2] * x + v[2] * y + nz * up];
			};
			const scab: number[] = [];
			for (let i = 0; i < 6; i++) {
				const [a, b, e, g] = [spot(i, 1, -s * 0.25), spot(i + 1, 1, -s * 0.25), spot(i + 1, 0.62, s * 0.42), spot(i, 0.62, s * 0.42)];
				// Wound to face away from the cap: u, v and the normal are right-handed.
				scab.push(...a, ...b, ...e, ...a, ...e, ...g, ...g, ...e, ...spot(0, 0, s * 0.5));
			}
			p.add(soup(scab), { color: 0xd8c8a0, top: 0xfaf2dc, tint: 0.04 });
		}
		// Young ones at its foot, inside the block.
		const young = 2 + (seed % 2);
		for (let i = 0; i < young; i++) {
			const a = 0.5 + i * 2.3 + rng.next() * 0.5;
			const far = r * 0.82;
			const small = Math.min(0.12, r * (0.15 + rng.next() * 0.07));
			addToadstool(p, [Math.sin(a) * far, 0, Math.cos(a) * far], small, small * (1.1 + rng.next() * 0.6), { color, spots: 3, lean: (rng.next() - 0.5) * 0.3 });
			addTuft(p, Math.sin(a + 0.7) * far, Math.cos(a + 0.7) * far, 0.2, 3);
		}
	} else {
		// Soot round its foot, bits of cap in it, and embers.
		const soot = Array.from({ length: 12 }, (_, i): V3 => [Math.sin((i / 12) * TAU) * r * (0.9 + rng.next() * 0.12), 0.012, Math.cos((i / 12) * TAU) * r * (0.9 + rng.next() * 0.12)]);
		p.add(soup(soot.flatMap((q, i) => [0, 0.012, 0, ...q, ...soot[(i + 1) % 12]!])), { color: 0x1c1612, tint: 0.1, keep: true });
		for (let i = 0; i < 5; i++) {
			const a = i * 1.3 + rng.next() * 0.6;
			const s = r * (0.16 + rng.next() * 0.14);
			addStone(p, hewn(rng, { w: s * 1.8, d: s, h: s * 0.6, sides: 5, shoulders: 2, chips: 0 }), { color: 0x4a3a30, top: i % 2 ? 0xb8a890 : 0x8a5040, at: [Math.sin(a) * r * 0.86, 0, Math.cos(a) * r * 0.86], rot: [0, a, 0] });
		}
		for (let i = 0; i < 3; i++) {
			const a = i * 2.1 + rng.next();
			const [x, z] = [Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.75];
			p.add(soup([x - 0.03, 0.02, z + 0.02, x + 0.03, 0.02, z + 0.02, x, 0.06, z, x + 0.03, 0.02, z + 0.02, x, 0.02, z - 0.03, x, 0.06, z, x, 0.02, z - 0.03, x - 0.03, 0.02, z + 0.02, x, 0.06, z]), { color: PALETTE.ember, top: 0xffc060, keep: true });
		}
	}
	return piece(burnt ? 'kit:toadstool-burnt' : 'kit:toadstool', p);
}

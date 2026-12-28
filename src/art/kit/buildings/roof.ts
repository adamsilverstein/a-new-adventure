import type { BufferGeometry } from 'three';
import { PALETTE } from '../../palette';
import type { Parts } from '../parts';
import { beam, jig, pick, Soup, type V3 } from './shapes';

export type RoofStyle = 'tile' | 'thatch';

export interface RoofOptions {
	/** Length of the ridge and distance eave to eave, metres, both with overhang. */
	len: number;
	span: number;
	/** Height of the eaves, and of the ridge over them. */
	eave: number;
	rise: number;
	/** How far the ridge has settled in the middle. */
	sag?: number;
	style?: RoofStyle;
	colours: readonly number[];
	/** The lit top of a ridge tile. */
	ridge?: number;
	/** The boards under the tiles, which show in the joints. */
	deck?: number;
	/** The deck and barge boards are gone while the roof is faded, so the heir behind it is dimmed by the tiles alone. */
	tilesOnlyFaded?: boolean;
	/** A tile's width and the length of it that shows. */
	tile?: [number, number];
	/** The ridge runs along x; true turns the roof so it runs along z. */
	turned?: boolean;
	/** Where the front has no tiles yet: `u` along the roof from its middle, metres, `v` from the eave (0) to the ridge (1). */
	bare?: (u: number, v: number) => boolean;
	/** No tile is missing. */
	whole?: boolean;
	/** Tiles gone green, 0-1. */
	mossy?: number;
}

/**
 * A gabled roof with a sagging ridge and kicked-out eaves, laid course by course: clay tiles or bundles of thatch.
 * Each course covers the top of the one below; a dark deck shows wherever one has slipped. Laps are kept short and
 * tiles have no sides: when the roof fades to show the heir behind it, every layer dims them.
 * Call what it returns once the rest of the piece is built.
 */
export function gableRoof(p: Parts, o: RoofOptions): () => void {
	/** What only some roofs have, drawn last so the rest of the piece falls out the same with or without it. */
	const last: (() => void)[] = [];
	const { rng } = p;
	const { len, span, eave, rise, sag = 0.12, style = 'tile', colours, turned = false, mossy = 0.06 } = o;
	const thatch = style === 'thatch';
	const pitch = Math.atan2(rise, span / 2);
	const slope = Math.hypot(rise, span / 2);
	const wave = rng.next() * 6;
	const kick = thatch ? 0.05 : 0.14;
	const cy = Math.cos(pitch);
	const sy = Math.sin(pitch);
	/** A point on the side facing `s` x z: `u` along the roof, `v` from the eave (0) to the ridge (1), `n` clear of the deck. */
	const at = (s: number, u: number, v: number, n: number): V3 => {
		const drop = sag * (1 - (2 * u / len) ** 2) * (0.35 + 0.65 * v) + Math.sin(u * 1.6 + wave) * sag * 0.2;
		const flare = Math.max(0, 0.35 - v) ** 2 * kick * 8;
		return [u * s, eave + rise * v - drop + flare + n * cy, s * ((span / 2) * (1 - v) + n * sy)];
	};
	const add = (geo: BufferGeometry, color: number, top = color, tint = 0.07, solidOnly = false) => p.add(geo, { color, top, tint, solidOnly, rot: turned ? [0, Math.PI / 2, 0] : [0, 0, 0] });

	const thick = thatch ? 0.16 : 0.055;
	const [tileW, tileL] = o.tile ?? (thatch ? [Math.max(0.5, len * 0.05), 1.2] : [0.52, 0.52]);
	for (const s of [1, -1]) {
		// The deck: closed along the slope, so it throws the roof's shadow. The barge boards cover its ends.
		// Its rows sit closest where the eaves curve, so it stays under the tiles.
		const deck = new Soup();
		const vs = [0, 0.16, 0.35, 0.995];
		const cols = 6;
		const half = len / 2 - 0.03;
		for (let i = 0; i < cols; i++) {
			const l = -half + (i * half * 2) / cols;
			const r = l + (half * 2) / cols;
			for (let k = 0; k < 3; k++) {
				const [v0, v1] = [vs[k]!, vs[k + 1]!];
				deck.quad(at(s, l, v0, -0.015), at(s, r, v0, -0.015), at(s, r, v1, -0.015), at(s, l, v1, -0.015));
				deck.quad(at(s, l, v1, -0.095), at(s, r, v1, -0.095), at(s, r, v0, -0.095), at(s, l, v0, -0.095));
			}
			deck.quad(at(s, l, 0, -0.095), at(s, r, 0, -0.095), at(s, r, 0, -0.015), at(s, l, 0, -0.015));
		}
		add(deck.geometry(), o.deck ?? (thatch ? 0x6a4c22 : 0x4a2418), undefined, 0.03, o.tilesOnlyFaded);

		// The far slope is seen at a glancing angle: longer, wider pieces do.
		const far = s < 0 ? 1.45 : 1;
		const rows = Math.max(2, Math.round(slope / (tileL * far)));
		const n = Math.max(3, Math.round(len / (tileW * far)));
		const width = len / n;
		for (let row = 0; row < rows; row++) {
			const v1 = (row + 1) / rows;
			for (let i = 0; i <= n - (row % 2 ? 0 : 1); i++) {
				let l = -len / 2 + (i - (row % 2 ? 0.5 : 0)) * width;
				let r = l + width;
				// Each row stops at its own distance from the gable, so their edges don't share a plane.
				const edge = 0.01 + row * 0.005;
				l = Math.max(l + 0.01, -len / 2 + edge);
				r = Math.min(r - 0.01, len / 2 - edge);
				const slip = rng.next();
				// One in forty is gone.
				if (!thatch && slip > 0.975 && row > 0) {
					if (o.whole) last.push(() => add(new Soup().quad(at(s, l, row / rows - 0.03, thick), at(s, r, row / rows - 0.03, thick), at(s, r, Math.min(1, v1 + 0.02), 0.012), at(s, l, Math.min(1, v1 + 0.02), 0.012)).geometry(), colours[0]!, undefined, 0.08));
					continue;
				}
				const drop = thatch ? rng.next() * 0.17 : slip < 0.07 ? 0.12 : rng.next() * 0.035;
				const skew = jig(rng, thatch ? 0.07 : 0.018);
				const v0 = row / rows - drop / slope - (row === 0 ? 0.01 : 0.02);
				const top = 0.012;
				const low = top + thick * (0.85 + rng.next() * 0.4);
				const g = new Soup();
				const A = at(s, l, v0 + skew, low);
				const B = at(s, r, v0 - skew, low);
				const C = at(s, r, Math.min(1, v1 + 0.02), top);
				const D = at(s, l, Math.min(1, v1 + 0.02), top);
				const a = at(s, l, v0 + skew, 0.002);
				const b = at(s, r, v0 - skew, 0.002);
				if (thatch) {
					// Two points to a bundle: the cut ends of the straw.
					const m = at(s, (l + r) / 2 + jig(rng, width * 0.2), v0 + 0.035, low * 1.05);
					g.tri(A, m, D).tri(m, B, C).tri(m, C, D);
					g.quad(a, at(s, (l + r) / 2, v0 + 0.03, 0.002), m, A).quad(at(s, (l + r) / 2, v0 + 0.03, 0.002), b, B, m);
				} else g.quad(A, B, C, D).quad(a, b, B, A);
				const green = rng.next() < mossy * (row === 0 ? 2 : 1);
				const c = green ? pick(rng, [0x7a7a3a, 0x8a7040]) : pick(rng, colours);
				p.hush = s > 0 && !!o.bare?.((l + r) / 2, (row + 0.5) / rows);
				add(g.geometry(), c, undefined, thatch ? 0.12 : 0.08);
				p.hush = false;
			}
		}
	}

	// Rafters and laths where the tiles are still to come.
	if (o.bare) {
		const wood = (geo: BufferGeometry, color: number) => void last.push(() => add(geo, color, undefined, 0.1));
		const strip = (u0: number, u1: number, v0: number, v1: number, n: number) => new Soup().quad(at(1, u0, v0, n), at(1, u1, v0, n), at(1, u1, v1, n), at(1, u0, v1, n)).quad(at(1, u0, v0, 0), at(1, u1, v0, 0), at(1, u1, v0, n), at(1, u0, v0, n)).geometry();
		for (let u = -len / 2 + 0.3; u < len / 2; u += 0.62) for (let v = 0.04; v < 0.96; v += 0.08) if (o.bare(u, v + 0.04)) wood(strip(u, u + 0.13, v, v + 0.08, 0.03), 0x9a6a3e);
		for (let v = 0.06; v < 0.96; v += 0.115) for (let u = -len / 2 + 0.05; u < len / 2; u += 0.3) if (o.bare(u + 0.15, v)) wood(strip(u, u + 0.3, v, v + 0.03, 0.06), 0xc79a62);
	}

	// The ridge: half-round tiles, each lapped over the next, or a bolster of straw with a scalloped skirt.
	const caps = Math.max(3, Math.round(len / (thatch ? 0.5 : 0.62)));
	for (let i = 0; i < caps; i++) {
		const step = len / caps;
		const u0 = -len / 2 + i * step - (i ? 0.05 : 0);
		const u1 = -len / 2 + (i + 1) * step;
		const ring = (u: number, k: number, hem = 0): V3[] => {
			const y = at(1, u, 1, 0)[1];
			const q = thatch ? 0.36 * k : 0.2 * k;
			const t = thatch ? 0.2 * k : 0.11 * k;
			const lowY = y - (q * rise) / (span / 2) + (thatch ? 0.2 : 0.07) - hem;
			return [[u, lowY, q], [u, y + t * 0.75, q * 0.42], [u, y + t, -q * 0.36], [u, lowY, -q]];
		};
		const g = new Soup();
		const lift = 1 + jig(rng, 0.04);
		const a = ring(u0, 1.06 * lift, thatch ? jig(rng, 0.03) : 0);
		const b = ring(u1, (thatch ? 1.02 : 0.9) * lift, thatch ? jig(rng, 0.03) : 0);
		for (let k = 0; k < 3; k++) g.quad(a[k]!, b[k]!, b[k + 1]!, a[k + 1]!);
		g.quad(a[0]!, a[1]!, a[2]!, a[3]!).quad(b[3]!, b[2]!, b[1]!, b[0]!);
		if (thatch) {
			const mid = (u0 + u1) / 2;
			const low = ring(mid, 1.35, 0.1);
			g.tri(a[0]!, low[0]!, b[0]!).tri(b[3]!, low[3]!, a[3]!);
		}
		add(g.geometry(), thatch ? pick(rng, [0x967638, 0xa58444]) : pick(rng, colours), thatch ? 0xc0a05c : (o.ridge ?? 0xd8784e));
	}
	if (thatch) {
		// Hazel rods pin the ridge down, on the side the camera sees.
		for (const s of turned ? [1, -1] : [1]) {
			const rods = Math.max(2, Math.round(len / 1.1));
			for (let i = 0; i < rods; i++) {
				const u = -len / 2 + ((i + 0.5) * len) / rods;
				const y = at(1, u, 1, 0)[1];
				p.add(beam(rng, len / rods + 0.05, 0.035, 0.035, 0.006), { color: PALETTE.timber, at: turned ? [s * 0.27, y - 0.02, -u] : [u, y - 0.02, s * 0.27], rot: turned ? [0, Math.PI / 2, 0] : [0, 0, i % 2 ? 0.07 : -0.07] });
			}
		}
	}

	// Barge boards close each gable and cross over the ridge.
	for (const e of [-1, 1]) for (const s of [1, -1]) {
		const g = new Soup();
		const x = (e * len) / 2;
		// From just inside the last tile. Each pair laps at the ridge, one board outside the other.
		const x0 = x - e * 0.06;
		const x1 = x + e * (s > 0 ? 0.105 : 0.055);
		const line = (v: number, n: number, X: number): V3 => {
			const [, y, z] = at(s, x * s, v, n);
			return [X, y, z];
		};
		const N = thatch ? [-0.2, 0.05] as const : [-0.17, 0.09] as const;
		for (const [v0, v1] of [[-0.02, 0.33], [0.33, 1.07]] as const) {
			const q = [line(v0, N[0], x1), line(v1, N[0], x1), line(v1, N[1], x1), line(v0, N[1], x1)] as const;
			const i = [line(v0, N[0], x0), line(v1, N[0], x0), line(v1, N[1], x0), line(v0, N[1], x0)] as const;
			const flip = e * s > 0;
			// Outer face, top edge, both ends. The inner face lies against the tiles.
			const face = (a: V3, b: V3, c: V3, d: V3) => (flip ? g.quad(d, c, b, a) : g.quad(a, b, c, d));
			face(q[3], q[2], q[1], q[0]);
			face(i[3], i[2], q[2], q[3]);
			face(q[0], q[1], i[1], i[0]);
			face(q[0], i[0], i[3], q[3]);
			face(q[2], i[2], i[1], q[1]);
		}
		add(g.geometry(), PALETTE.timberDark, PALETTE.timber, undefined, o.tilesOnlyFaded);
	}
	return () => last.forEach((draw) => draw());
}

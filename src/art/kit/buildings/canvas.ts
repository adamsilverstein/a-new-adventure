import { BufferGeometry, BoxGeometry, CylinderGeometry, Float32BufferAttribute, type Group, IcosahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { tapered } from '../../creatures/shapes';
import { materials } from '../../materials';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { lumpy, Parts } from '../parts';
import { cuts } from './masonry';
import { batten, beam, board, cutout, type Face, jig, on, pick, seen, sleeve, Soup, stud, type V3, wrap } from './shapes';

const ROPE = 0xc8b088;

/** A sheet of cloth over a grid of points, closed with a second layer `thick` below so it throws a shadow. `top` winds counter-clockwise. */
function sheet(cols: number, rows: number, at: (u: number, v: number) => V3, thick: V3): BufferGeometry {
	const s = new Soup();
	const low = (q: V3): V3 => [q[0] - thick[0], q[1] - thick[1], q[2] - thick[2]];
	const g = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => at(i / cols, j / rows)));
	for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
		const q = [g[j]![i]!, g[j]![i + 1]!, g[j + 1]![i + 1]!, g[j + 1]![i]!] as const;
		s.quad(...q).quad(low(q[3]), low(q[2]), low(q[1]), low(q[0]));
	}
	for (let i = 0; i < cols; i++) {
		const [a, b, c, d] = [g[0]![i]!, g[0]![i + 1]!, g[rows]![i]!, g[rows]![i + 1]!];
		s.quad(low(a), low(b), b, a).quad(c, d, low(d), low(c));
	}
	for (let j = 0; j < rows; j++) {
		const [a, b, c, d] = [g[j]![0]!, g[j + 1]![0]!, g[j]![cols]!, g[j + 1]![cols]!];
		s.quad(low(b), low(a), a, b).quad(low(c), low(d), d, c);
	}
	return s.geometry();
}

/** A canvas tent filling a footprint: an A-frame along its long side, sagging between its ropes, its flaps tied back from a dark opening facing +z. */
export function tent({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const canvas = [0xe8d8b0, 0xd8c098, 0xc8a878][seed % 3] ?? 0xe8d8b0;
	const shade = 0xa88a60;
	const half = w / 2;
	const ridge = (z: number) => h - 0.07 * (1 - ((2 * z) / d) ** 2);
	for (const s of [-1, 1]) {
		const n = d >= 2 ? 6 : 4;
		const at = (u: number, v: number): V3 => {
			// Seen from outside, u runs left to right and v from the hem up.
			const z = s * (0.5 - u) * d;
			const belly = Math.sin(v * Math.PI) * (0.05 + 0.09 * Math.sin(u * Math.PI));
			// The hem is pegged at every other point and rides up between.
			const hem = v === 0 ? Math.abs(Math.sin(u * n * 0.5 * Math.PI)) * 0.07 : 0;
			return [s * ((half - 0.02) * (1 - v) - belly * 0.8), hem + ridge(z) * v - belly * 0.5, z];
		};
		p.add(sheet(n, 4, at, [s * 0.03, 0.03, 0]), { color: shade, top: canvas, tint: 0.045 });
		// Seams, a patch, and guy ropes out to pegs.
		for (const u of [1 / 3, 2 / 3]) {
			const line = [0.02, 0.35, 0.7, 0.98].map((v): V3 => {
				const q = at(u, v);
				return [q[0] + s * 0.004, q[1] + 0.004, q[2]];
			});
			p.add(tapered(line, 0.014, 0.014, 4, 3), { color: 0x9a7c52 });
		}
		const m = at(0.62, 0.42);
		const pitch = Math.atan2(h, half);
		p.add(board(rng, 0.42, 0.36, 0.02, 0.05), { color: pick(rng, [0xb8704a, 0x7f8a5a, 0x8a6a7a]), at: [m[0] + s * 0.03, m[1] + 0.03, m[2]], rot: [-(Math.PI / 2 - pitch), (s * Math.PI) / 2, 0.15] });
		for (const u of [0.02, 0.98]) {
			const top = at(u, 0.72);
			const peg: V3 = [s * (half + 0.3), 0.03, top[2]];
			p.add(tapered([top, [(top[0] + peg[0]) / 2, (top[1] + peg[1]) / 2 - 0.05, top[2]], peg], 0.014, 0.014, 3, 3), { color: ROPE });
			p.add(beam(rng, 0.045, 0.2, 0.045, 0.006), { color: PALETTE.timber, top: 0xb8864e, at: [peg[0], 0.07, peg[2]], rot: [0, 0, -s * 0.4] });
		}
	}
	// The dark inside, set back behind the flaps, and the far end closed.
	const inner = half - 0.1;
	p.add(cutout([[-inner, 0], [inner, 0], [0, h - 0.14]], 0.03), { color: 0x2a2018, top: 0x1c140e, tint: 0.02, at: [0, 0, d / 2 - 0.16] });
	p.add(cutout([[-inner, 0], [inner, 0], [0, h - 0.14]], 0.03), { color: shade, top: canvas, at: [0, 0, -d / 2 + 0.06] });
	for (const s of [-1, 1]) {
		// Each flap: down the slope, then gathered to a tie a third of the way up.
		const z = d / 2 - 0.03;
		const top: V3 = [s * 0.02, h - 0.12, z];
		const out: V3 = [s * (half - 0.06), 0.02, z];
		const tie: V3 = [s * half * 0.6, h * 0.34, z + 0.07];
		const foot: V3 = [s * half * 0.42, 0.02, z + 0.1];
		const fold: V3 = [s * half * 0.34, h * 0.52, z + 0.05];
		const g = new Soup();
		const tri = (a: V3, b: V3, c: V3) => (s > 0 ? g.tri(a, b, c) : g.tri(a, c, b));
		tri(top, tie, out);
		tri(top, fold, tie);
		tri(out, tie, foot);
		p.add(g.geometry(), { color: shade, top: canvas });
		p.add(new TorusGeometry(0.06, 0.018, 3, 6), { color: PALETTE.family, at: tie, rot: [0, 0.4 * s, 0] });
	}
	// Ridge pole, and crossed poles at each end.
	p.add(new CylinderGeometry(0.045, 0.05, d + 0.36, 6), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h + 0.015, 0], rot: [Math.PI / 2, 0, 0] });
	for (const e of [-1, 1]) for (const s of [-1, 1]) {
		const z = e * (d / 2 + 0.05 + (s > 0 ? 0.07 : 0));
		p.add(tapered([[s * (half - 0.02), 0, z], [s * half * 0.45, h * 0.55, z], [-s * half * 0.12, h * 1.1, z]], 0.045, 0.035, 3, 6), { color: PALETTE.timberDark, top: PALETTE.timber, tint: 0.12 });
	}
	for (const e of [-1, 1]) p.add(new TorusGeometry(0.075, 0.022, 4, 7), { color: ROPE, at: [0, h, e * (d / 2 + 0.09)], rot: [0.2, 0, 0] });
	return wrap('kit:tent', p);
}

/** A market stall: a boarded counter with trays of goods, and a striped, scalloped awning sagging on posts. */
export function stall({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const stripe = [PALETTE.family, 0x3d64a8, 0x4c7a2c][seed % 3] ?? PALETTE.family;
	const slab = 0.07;
	p.add(sleeve(w - 0.08, h - slab, d - 0.08), { color: 0x2e1c12, at: [0, (h - slab) / 2, 0] });
	// Boarded sides with a rail across. The far side is never seen.
	const faces: [Face, number][] = [[{ yaw: 0, out: d / 2 - 0.04 }, w], [{ yaw: Math.PI / 2, out: w / 2 - 0.04 }, d], [{ yaw: -Math.PI / 2, out: w / 2 - 0.04 }, d]];
	for (const [f, len] of faces) {
		for (const [a, b] of cuts(rng, -len / 2 + 0.05, len - 0.1, f.yaw ? 0.4 : 0.3, false, 0.1)) {
			const tall = h - slab - 0.03 - rng.next() * 0.03;
			on(p, f, batten(rng, b - a - 0.02, tall, 0.04, 0.005), { color: pick(rng, [PALETTE.timber, 0x6e4224, 0x80502e]), top: 0x8a5a36, tint: 0.1, at: [(a + b) / 2, tall / 2 + 0.02, -0.008] });
		}
		on(p, f, batten(rng, len - 0.12, 0.1, 0.04, 0.006), { color: PALETTE.timberDark, at: [0, h * 0.45, 0.025] });
	}
	const boards = cuts(rng, -d / 2 - 0.04, d + 0.08, 0.36, false, 0.1);
	for (const [i, [a, b]] of boards.entries()) {
		const front = i === boards.length - 1;
		const geo = front ? board(rng, w + 0.1, slab, b - a - 0.015, 0.03) : seen(beam(rng, w + 0.08 + jig(rng, 0.02), slab, b - a - 0.015, 0.003));
		p.add(geo, { color: i % 2 ? PALETTE.timber : 0x8a5a36, top: 0xa8784a, at: [0, h - slab / 2 - rng.next() * 0.004, (a + b) / 2] });
	}

	const top = 2.3;
	const deep = d + 0.5;
	const lean = Math.min(0.2, 0.55 / deep);
	/** The awning's height at z: it falls towards the camera, sagging between the posts. */
	const cloth = (x: number, z: number) => top + 0.12 - Math.tan(lean) * (z - 0.1) - 0.1 * Math.max(0, 1 - ((2 * (z - 0.1)) / deep) ** 2) - 0.03 * Math.cos((x / w) * Math.PI);
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
		const x = sx * (w / 2 - 0.05);
		const z = sz * (d / 2 - 0.05);
		const tall = cloth(x, z) - 0.05;
		p.add(beam(rng, 0.12, tall, 0.12), { color: PALETTE.timberDark, top: PALETTE.timber, at: [x, tall / 2, z] });
	}
	const n = Math.max(3, Math.round(w / 0.4)) | 1;
	const wide = (w + 0.16) / n;
	const z0 = 0.1 - deep / 2;
	const x0 = -w / 2 - 0.08;
	// The cloth's underside, in one: it throws the shade.
	const under = new Soup();
	const rows = 5;
	for (let j = 0; j < rows; j++) {
		const [za, zb] = [z0 + (deep * j) / rows, z0 + (deep * (j + 1)) / rows];
		const low = (x: number, z: number): V3 => [x, cloth(x, z) - 0.035, z];
		under.quad(low(x0, za), low(-x0, za), low(-x0, zb), low(x0, zb));
	}
	p.add(under.geometry(), { color: 0x8a7a60 });
	for (let i = 0; i < n; i++) {
		const x = x0 + i * wide;
		const c = i % 2 ? stripe : PALETTE.cloth;
		const strip = new Soup();
		const at = (u: number, k: number, drop = 0): V3 => {
			const z = z0 + (deep * k) / rows;
			return [x + u * wide, cloth(x + u * wide, z) - drop, z];
		};
		for (let k = 0; k < rows; k++) {
			strip.quad(at(0, k + 1), at(1, k + 1), at(1, k), at(0, k));
			// The hem down each side of the awning.
			if (i === 0) strip.quad(at(0, k, 0.05), at(0, k + 1, 0.05), at(0, k + 1), at(0, k));
			if (i === n - 1) strip.quad(at(1, k + 1, 0.05), at(1, k, 0.05), at(1, k), at(1, k + 1));
		}
		// And the front lip, behind the valance.
		strip.quad(at(0, rows, 0.05), at(1, rows, 0.05), at(1, rows), at(0, rows));
		p.add(strip.geometry(), { color: c, tint: 0.05 });
		// The valance: a rounded scallop along the front.
		const y = Math.min(cloth(x, z0 + deep), cloth(x + wide, z0 + deep)) - 0.004;
		const r = wide / 2;
		const hem: V3[] = [[-r, 0, 0], [-r, -0.13, 0], [-r * 0.6, -0.21, 0], [r * 0.6, -0.21, 0], [r, -0.13, 0], [r, 0, 0]];
		const scallop = new Soup();
		for (let k = 1; k < hem.length - 1; k++) scallop.tri(hem[0]!, hem[k]!, hem[k + 1]!);
		p.add(scallop.geometry(), { color: c, tint: 0.03, at: [x + r, y, z0 + deep + 0.012], rot: [0.12 + rng.next() * 0.1, 0, 0] });
	}

	// Trays of goods along the counter, tipped towards the buyer.
	const long = w >= d;
	const run = (long ? w : d) - 0.3;
	const trays = Math.max(1, Math.round(run / 0.72));
	for (let i = 0; i < trays; i++) {
		const t = -run / 2 + ((i + 0.5) * run) / trays;
		// Further back than this, the awning hides the counter.
		if (!long && t < d / 2 - 1.7) continue;
		const tw = run / trays - 0.1;
		const td = Math.min(0.6, (long ? d : w) - 0.4);
		const [bw, bd] = long ? [tw, td] : [td, tw];
		const at = (x: number, y: number, z: number): V3 => {
			const cx = long ? t : w * 0.12 * (seed % 2 ? 1 : -1);
			const cz = long ? d * 0.12 : t;
			return [cx + x, h + y + (bd / 2 - z) * 0.18, cz + z];
		};
		const tilt = Math.atan(0.18);
		p.add(new PlaneGeometry(bw, bd).rotateX(-Math.PI / 2), { color: 0x6e4a28, at: at(0, 0.055, 0), rot: [tilt, 0, 0] });
		for (const s of [-1, 1]) {
			p.add(seen(beam(rng, bw + 0.04, 0.13, 0.03, 0.004)), { color: 0x9a6a3e, top: 0xb8864e, at: at(0, 0.07, (s * bd) / 2), rot: [tilt, 0, 0] });
			p.add(seen(beam(rng, 0.03, 0.12, bd, 0.004)), { color: 0x9a6a3e, top: 0xb8864e, at: at((s * bw) / 2, 0.07, 0), rot: [tilt, 0, 0] });
		}
		goods(p, (seed + i) % 4, bw, bd, at);
	}
	// A string of onions on one post, a lantern on the other.
	const hx = w / 2 - 0.12;
	const hz = d / 2 + 0.03;
	for (let i = 0; i < 6; i++) p.add(seen(new SphereGeometry(0.052, 5, 4)), { color: pick(rng, [0xd8a860, 0xc88a4a, 0xe0c890]), at: [-hx + (i % 2 ? 0.035 : -0.035), top - 0.75 - i * 0.065, hz + 0.02] });
	p.add(new CylinderGeometry(0.055, 0.07, 0.17, 4), { color: 0xffb648, top: 0xffe28a, tint: 0, at: [hx, top - 0.82, hz + 0.06] });
	p.add(new CylinderGeometry(0.02, 0.1, 0.09, 4), { color: PALETTE.iron, at: [hx, top - 0.69, hz + 0.06] });
	return wrap('kit:stall', p);
}

/** Fill a tray `w` by `d`: apples, loaves, cabbages or rolls of cloth. */
function goods(p: Parts, kind: number, w: number, d: number, at: (x: number, y: number, z: number) => V3): void {
	const { rng } = p;
	const grid = (size: number, each: (x: number, z: number, i: number) => void) => {
		const nx = Math.max(1, Math.round((w - 0.06) / size));
		const nz = Math.max(1, Math.round((d - 0.06) / size));
		for (let i = 0; i < nx * nz; i++) each((((i % nx) + 0.5) / nx - 0.5) * (w - 0.06), ((Math.floor(i / nx) + 0.5) / nz - 0.5) * (d - 0.06), i);
	};
	if (kind === 0) {
		grid(0.17, (x, z, i) => p.add(seen(lumpy(new IcosahedronGeometry(0.088, 0).rotateZ(i * 0.7).rotateX(i * 1.1), 0.08, i + 3)), { color: pick(rng, [PALETTE.mushroom, 0xc83a34, 0xe08a3a]), top: 0xf09a50, at: at(x + jig(rng, 0.015), 0.11 + rng.next() * 0.05, z) }));
	} else if (kind === 1) {
		grid(0.25, (x, z, i) => {
			p.add(seen(lumpy(new SphereGeometry(0.13, 6, 4), 0.06, i)), { color: 0xa8662c, top: 0xe0a858, at: at(x, 0.11, z), rot: [0, jig(rng, 0.4), 0], scale: [0.85, 0.62, 1.1] });
			p.add(seen(new BoxGeometry(0.11, 0.02, 0.025)), { color: 0xf0d090, at: at(x, 0.192, z), rot: [0.15, 0.5, 0] });
		});
	} else if (kind === 2) {
		grid(0.27, (x, z, i) => {
			p.add(seen(lumpy(new IcosahedronGeometry(0.105, 0), 0.05, i)), { color: PALETTE.leafLight, top: 0xc4dc84, at: at(x, 0.14, z) });
			for (let k = 0; k < 4; k++) {
				const a = (k / 4) * Math.PI * 2 + i;
				// Its outer leaves, laid open round the heart. Mirrored, so they show their insides.
				p.add(seen(new CylinderGeometry(0.09, 0.03, 0.15, 3, 1, true, -Math.PI / 2, Math.PI).scale(-1, 1, 0.55).rotateX(0.45).rotateY(a)), { color: PALETTE.leaf, top: 0x9cc85a, at: at(x + Math.sin(a) * 0.055, 0.13, z + Math.cos(a) * 0.055) });
			}
		});
	} else {
		const n = Math.max(2, Math.floor(d / 0.15));
		for (let i = 0; i < n; i++) p.add(seen(new CylinderGeometry(0.066, 0.066, w * (0.82 + rng.next() * 0.12), 7).rotateZ(Math.PI / 2)), { color: pick(rng, [0x3d64a8, PALETTE.family, 0xd8b048, 0x6a4a8a]), tint: 0.1, at: at(jig(rng, 0.02), 0.12, -d / 2 + ((i + 0.5) * d) / n) });
	}
}

/** The cloth banner on the family chest's pole: a swallowtail in folds, edged in gold, with the family's crown on both sides. */
export function banner({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const cols = 8;
	const wave = (x: number) => Math.sin((x + 0.35) * 11) * 0.035 * (x + 0.45);
	const flag = new PlaneGeometry(0.7, 0.45, cols, 2);
	const pos = flag.getAttribute('position');
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		// The fly end is cut to two points.
		const u = (x + 0.35) / 0.7;
		const cut = Math.abs(y) < 0.01 ? x - u * u * 0.2 : x;
		pos.setXYZ(i, cut, y * (1 - 0.06 * u), wave(cut));
	}
	p.add(flag, { color: 0x8f2020, top: 0xc83a3a });
	// Gold hems along the top and bottom, a sleeve of loops at the pole.
	const hem = (y: number): BufferGeometry => {
		const verts: number[] = [];
		const xs = Array.from({ length: cols + 1 }, (_, i) => -0.35 + (0.7 * i) / cols);
		for (const f of [1, -1]) for (let i = 0; i < cols; i++) {
			const [a, b] = [xs[i]!, xs[i + 1]!];
			const q = (x: number, dy: number): V3 => [x, (y + dy) * (1 - (0.06 * (x + 0.35)) / 0.7), wave(x) + f * 0.008];
			const [A, B, C, D] = [q(a, -0.018), q(b, -0.018), q(b, 0.018), q(a, 0.018)];
			for (const v of f > 0 ? [A, B, C, A, C, D] : [C, B, A, D, C, A]) verts.push(...v);
		}
		return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(verts, 3));
	};
	for (const y of [-0.2, 0.2]) p.add(hem(y), { color: PALETTE.familyGold, tint: 0.04 });
	for (const y of [-0.17, 0, 0.17]) p.add(new TorusGeometry(0.035, 0.012, 3, 6), { color: PALETTE.familyGold, at: [-0.37, y, 0], rot: [Math.PI / 2, 0, 0] });
	const crown: [number, number][] = [[-0.1, -0.07], [0.1, -0.07], [0.13, 0.08], [0.055, 0.01], [0, 0.1], [-0.055, 0.01], [-0.13, 0.08]];
	p.add(cutout(crown, 0.07), { color: PALETTE.familyGold, top: 0xf0cc60, at: [-0.06, 0, wave(-0.06)] });
	for (const f of [1, -1]) p.add(stud(), { color: 0xf8e6a0, at: [-0.06, -0.035, wave(-0.06) + f * 0.035], rot: [0, f > 0 ? 0 : Math.PI, 0], scale: [0.022, 0.022, 0.022] });
	return wrap('kit:banner', p, materials.cloth);
}

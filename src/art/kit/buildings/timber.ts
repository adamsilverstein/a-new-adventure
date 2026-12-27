import { type BufferGeometry, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { lumpy, Parts } from '../parts';
import { addBark, lie } from '../timber';
import { cuts, moss, STONES, strut } from './masonry';
import { gableRoof } from './roof';
import { beam, block, board, cutout, type Face, foliage, jig, on, pick, Soup, stud, type V3, wrap } from './shapes';

const PLANKS = [PALETTE.timber, 0x8a5a36, 0x80502e, 0x94643c];
const ROPE = 0xc8b088;

/** A post hewn from a log, its top cut to a slope. */
const stake = (r: number, h: number, seed: number): BufferGeometry => lumpy(new CylinderGeometry(r * 0.86, r, h, 6), 0.03, seed);

/** Rope wound round a post: two or three turns. */
function lashing(p: Parts, at: V3, r: number, turns = 2): void {
	for (let i = 0; i < turns; i++) p.add(new TorusGeometry(r, 0.018, 3, 7), { color: ROPE, top: 0xe0cca0, at: [at[0], at[1] + (i - (turns - 1) / 2) * 0.036, at[2]], rot: [Math.PI / 2 + jig(p.rng, 0.12), 0, 0] });
}

/** A timber deck on braced posts (`platform` blocks). Thin, tall ones become a woven screen. */
export function platform({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const deep = along ? d : w;
	const place = (t: number, y: number, o: number): V3 => (along ? [t, y, o] : [o, y, t]);
	if (deep < 0.8 && h >= 0.9) {
		// Wattle hurdle: withies woven in and out of stakes, a hunter's hide.
		const gaps = Math.max(2, Math.round(len / 0.55));
		for (let i = 0; i <= gaps; i++) {
			const tall = h + 0.06 + rng.next() * 0.1;
			p.add(new CylinderGeometry(0.035, 0.05, tall, 5), { color: PALETTE.barkDark, top: PALETTE.bark, at: place(-len / 2 + (i * len) / gaps, tall / 2, 0), rot: [jig(rng, 0.03), 0, jig(rng, 0.03)] });
		}
		const rows = Math.max(3, Math.round((h - 0.08) / 0.13));
		for (let k = 0; k < rows; k++) {
			const y = 0.09 + (k * (h - 0.12)) / rows;
			// Peaks half way between turns, so each withy bows round every stake on alternate sides.
			const line: V3[] = Array.from({ length: gaps + 1 }, (_, i) => place(-len / 2 + (i * len) / gaps, y + jig(rng, 0.014), (i + k) % 2 ? 0.075 : -0.075));
			const over = jig(rng, 0.05);
			line[0] = place(-len / 2 - 0.07 + over, y, (k % 2 ? 0.04 : -0.04));
			line[gaps] = place(len / 2 + 0.07 + over, y, ((gaps + k) % 2 ? 0.04 : -0.04));
			const c = pick(rng, [PALETTE.straw, 0xb8954a, 0xa07c3c, 0x8a6a38]);
			p.add(tapered(line, 0.052, 0.036, gaps * 2, 4), { color: c, top: c, tint: 0.12 });
		}
		// Bracken stuffed through the weave.
		for (let i = 0; i < 3; i++) foliage(p, place(jig(rng, len * 0.4), h * (0.5 + rng.next() * 0.4), jig(rng, 0.06)), [0.16, 0.12, 0.16], 8, 0.2);
		return wrap('kit:hurdle', p);
	}

	const thick = 0.08;
	const inset = 0.12;
	const under = h - thick - 0.012;
	// Posts, stopping under the boards, a bearer along each side and a brace from every post to it.
	const spans = Math.max(1, Math.round(len / 2.2));
	for (const s of [-1, 1]) {
		const o = s * (deep / 2 - inset);
		for (let i = 0; i <= spans; i++) {
			const t = -len / 2 + inset + (i * (len - inset * 2)) / spans;
			p.add(beam(rng, 0.16, under, 0.16), { color: PALETTE.timberDark, at: place(t, under / 2, o) });
			if (h < 0.45) continue;
			const way = i === spans ? -1 : 1;
			strut(p, place(t + way * 0.05, h * 0.45, o), place(t + way * h * 0.5, under - 0.06, o), 0.08, PALETTE.timber);
		}
		p.add(beam(rng, along ? len - 0.06 : 0.13, 0.12, along ? 0.13 : len - 0.06), { color: PALETTE.timber, at: place(0, under - 0.06, o + s * 0.05) });
	}
	for (const [a, b] of cuts(rng, -deep / 2, deep, 0.3, false, 0.09)) {
		const o = (a + b) / 2;
		const wide = b - a - 0.022;
		// Boards end where they were sawn. The tops are level: the heir stands on them.
		const run = len + jig(rng, 0.05);
		const g = board(rng, run, thick, wide, 0.06);
		p.add(g, { color: pick(rng, PLANKS), top: 0xa8784a, tint: 0.1, at: place(jig(rng, 0.02), h - thick / 2, o), rot: along ? [0, 0, 0] : [0, Math.PI / 2, 0] });
		for (const s of [-1, 1]) for (const k of [-0.25, 0.25]) p.add(stud(), { color: 0x35302e, at: place(s * (len / 2 - inset), h, o + k * wide), rot: [-Math.PI / 2, 0, 0], scale: [0.018, 0.018, 0.014] });
	}
	return wrap('kit:platform', p);
}

/** A split-rail fence filling a footprint: leaning posts, rough rails lashed to them, one rail slipped. */
export function fence({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const place = (t: number, y: number, o: number): V3 => (along ? [t, y, o] : [o, y, t]);
	const gaps = Math.max(1, Math.round(len / 1.2));
	const at = (i: number) => -len / 2 + (i * len) / gaps;
	for (let i = 0; i <= gaps; i++) {
		const tall = h + 0.02 + rng.next() * 0.1;
		const lean: V3 = [jig(rng, 0.05), rng.next() * 3, jig(rng, 0.05)];
		p.add(stake(0.085, tall, seed + i), { color: PALETTE.timberDark, top: PALETTE.timber, tint: 0.12, at: place(at(i), tall / 2, 0), rot: lean });
		p.add(new CylinderGeometry(0.02, 0.075, 0.07, 6), { color: PALETTE.timber, top: 0xb8864e, at: place(at(i), tall + 0.02, 0), rot: lean });
		for (const y of [h * 0.42, h * 0.84]) if (i > 0 && i < gaps) lashing(p, place(at(i), y, 0), 0.105);
	}
	const slipped = gaps > 1 ? Math.floor(rng.next() * gaps) : -1;
	for (let i = 0; i < gaps; i++) for (const [k, y] of [h * 0.42, h * 0.84].entries()) {
		const side = (i + k) % 2 ? 0.075 : -0.075;
		const fall = i === slipped && k === 1 ? h * 0.32 : 0;
		const a = place(at(i) - 0.1, y + jig(rng, 0.03), side);
		const b = place(at(i + 1) + 0.1, y + jig(rng, 0.03) - fall, side);
		const m = place((at(i) + at(i + 1)) / 2, y - fall / 2 + jig(rng, 0.04), side + jig(rng, 0.02));
		p.add(tapered([a, m, b], 0.062, 0.048, 3, 5), { color: PALETTE.timber, top: pick(rng, [0x9a6a3e, 0x8a5a36]), tint: 0.14 });
		// The split ends, pale.
		for (const [e, s] of [[a, -1], [b, 1]] as const) p.add(new IcosahedronGeometry(0.052, 0), { color: 0xb8864e, at: e, scale: along ? [0.35, 1, 1] : [1, 1, 0.35], rot: [0, 0, s * 0.1] });
	}
	return wrap('kit:fence', p);
}

/** Round stone well with a tiled roof on posts, a windlass and a bucket. Water is the caller's (it animates). */
export function well({ r = 1, h = 1, seed = 1 }: { r?: number; h?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const n = Math.max(8, Math.round(r * 13));
	const rows = Math.max(1, Math.round((h - 0.16) / 0.28));
	const step = (h - 0.16) / rows;
	const ring = r * 0.9;
	for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
		const a = ((i + (k % 2) * 0.5 + jig(rng, 0.06)) / n) * Math.PI * 2;
		const q = ring + jig(rng, 0.018);
		p.add(block(rng, ((Math.PI * 2 * (ring + 0.14)) / n) * 0.96, step * 0.97, 0.3, 0.045), { color: pick(rng, STONES), top: PALETTE.stone, tint: 0.09, at: [Math.sin(a) * q, k * step, Math.cos(a) * q], rot: [0, a, 0] });
	}
	// Coping, wider than the wall, worn by ropes and elbows.
	const lids = Math.round(n * 0.75);
	for (let i = 0; i < lids; i++) {
		const a = ((i + 0.3) / lids) * Math.PI * 2;
		p.add(block(rng, ((Math.PI * 2 * (ring + 0.17)) / lids) * 0.95, 0.17, 0.4, 0.05), { color: pick(rng, STONES), top: pick(rng, [0xc8bcae, 0xbcae9c]), at: [Math.sin(a) * ring, h - 0.17 + rng.next() * 0.02, Math.cos(a) * ring], rot: [0, a, 0] });
	}
	moss(p, [ring * 0.7, h, ring * 0.68], 0.17);
	moss(p, [-ring * 0.95, h, ring * 0.15], 0.14);

	const postH = 2.4;
	const px = ring + 0.02;
	for (const s of [-1, 1]) {
		p.add(beam(rng, 0.17, postH, 0.17), { color: PALETTE.timberDark, top: PALETTE.timber, at: [s * px, postH / 2, 0] });
		for (const z of [-1, 1]) strut(p, [s * px, postH - 0.55, z * 0.04], [s * px, postH + 0.02, z * 0.46], 0.09, PALETTE.timber);
		p.add(beam(rng, 0.13, 0.13, 1.15), { color: PALETTE.timber, at: [s * px, postH + 0.03, 0] });
		p.add(new TorusGeometry(0.1, 0.022, 4, 8), { color: PALETTE.iron, at: [s * (px - 0.1), postH - 0.5, 0], rot: [0, Math.PI / 2, 0] });
	}
	gableRoof(p, { len: r * 2 + 0.6, span: 1.55, eave: postH + 0.02, rise: 0.6, sag: 0.06, colours: [PALETTE.roof, PALETTE.terracotta, 0x9c4029, 0xc4633f], tile: [0.32, 0.31], mossy: 0.12 })();

	// Windlass: a drum with rope wound on it, a crank outside the post, and a bucket on the end.
	const axle = postH - 0.5;
	p.add(new CylinderGeometry(0.075, 0.075, px * 2 + 0.3, 7), { color: PALETTE.timber, top: 0x9a6a3e, at: [0, axle, 0], rot: [0, 0, Math.PI / 2] });
	for (let i = 0; i < 5; i++) p.add(new TorusGeometry(0.092, 0.022, 4, 8), { color: ROPE, at: [-0.1 + i * 0.042, axle, 0], rot: [0, Math.PI / 2, 0] });
	p.add(beam(rng, 0.045, 0.32, 0.045, 0.004), { color: PALETTE.iron, at: [px + 0.2, axle - 0.13, 0.05], rot: [-0.4, 0, 0] });
	p.add(new CylinderGeometry(0.03, 0.03, 0.2, 5), { color: 0x9a6a3e, at: [px + 0.29, axle - 0.27, 0.11], rot: [0, 0, Math.PI / 2] });
	const by = postH - 1.12;
	p.add(new CylinderGeometry(0.013, 0.013, axle - by - 0.24, 4), { color: ROPE, at: [0.09, (axle + by + 0.24) / 2, 0.08] });
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2;
		p.add(beam(rng, 0.118, 0.27, 0.022, 0.003), { color: pick(rng, [0x7a5530, 0x8a6238]), top: 0x9a7044, tint: 0.12, at: [0.09 + Math.sin(a) * 0.155, by, 0.08 + Math.cos(a) * 0.155], rot: [0.1, a, 0] });
	}
	p.add(new CylinderGeometry(0.14, 0.14, 0.02, 9), { color: PALETTE.water, at: [0.09, by + 0.07, 0.08] });
	for (const [y, q] of [[-0.07, 0.163], [0.08, 0.178]] as const) p.add(new TorusGeometry(q, 0.013, 3, 9), { color: PALETTE.iron, at: [0.09, by + y, 0.08], rot: [Math.PI / 2, 0, 0] });
	p.add(new TorusGeometry(0.165, 0.012, 3, 8, Math.PI), { color: PALETTE.iron, at: [0.09, by + 0.12, 0.08], scale: [1, 0.85, 1] });
	return wrap('kit:well', p);
}

/** The water in a well of radius `r`: rings of ripple in flat facets, spreading from under the bucket. Drawn by the caller, whose water colour changes with the settings. */
export function wellWater({ r = 1 }: { r?: number } = {}): BufferGeometry {
	const rng = new Parts(1).rng;
	const seg = 14;
	const rings = [0, 0.14, 0.27, 0.42, 0.58, 0.8].map((q, k): V3[] =>
		Array.from({ length: seg }, (_, i) => {
			const a = ((i + (k % 2) / 2) / seg) * Math.PI * 2;
			return [Math.sin(a) * q * r, (k % 2 ? 0.022 : -0.012) + (k ? jig(rng, 0.006) : 0), Math.cos(a) * q * r];
		}),
	);
	const s = new Soup();
	for (let k = 0; k < rings.length - 1; k++) {
		const [a, b] = [rings[k]!, rings[k + 1]!];
		for (let i = 0; i < seg; i++) {
			const n = (i + 1) % seg;
			if (k % 2) s.tri(b[i]!, b[n]!, a[i]!).tri(b[n]!, a[n]!, a[i]!);
			else {
				if (k) s.tri(a[i]!, b[i]!, a[n]!);
				s.tri(b[i]!, b[n]!, a[k ? n : 0]!);
			}
		}
	}
	const g = s.geometry();
	g.computeVertexNormals();
	return g;
}

export interface DoorPiece {
	/** Frame: posts and a lintel (low doors have posts only). Door-local: opening along x, wall along -z. */
	frame: Group;
	/** The leaf, its hinge at the left post. Rotate about y to swing. */
	leaf: Group;
}

/** How far a door post stands into its opening, metres. */
export const DOOR_POST_INSET = 0.03;

/** A timber door frame and plank leaf, `w` wide. `low` for the camera-side gates. */
export function door({ w, low = false, depth = 0.6, seed = 1 }: { w: number; low?: boolean; depth?: number; seed?: number }): DoorPiece {
	const postH = low ? 1 : 2.6;
	const f = new Parts(seed);
	const { rng } = f;
	const mid = -depth / 2 + 0.05;
	// Each post stands a little into the opening, so its inner face is never on the plane of the wall's end (#435).
	const postX = w / 2 + 0.16 - DOOR_POST_INSET;
	for (const s of [-1, 1]) {
		// The post itself is true, for the same reason; what is fixed to it is rough.
		f.add(beam(rng, 0.32, postH, depth, 0), { color: PALETTE.timberDark, top: PALETTE.timber, tint: 0.09, at: [s * postX, postH / 2, mid] });
		f.add(block(rng, 0.42, 0.24, depth + 0.1, 0.05), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [s * postX, 0, mid] });
		for (const face of [0, Math.PI]) {
			const side: Face = { yaw: face, out: depth / 2, cz: mid };
			const t = face ? -s : s;
			// Long splits in the grain, and an iron strap with nails.
			for (const k of [-0.07, 0.06]) on(f, side, cutout([[-0.012, -0.5], [0.004, -0.2], [0.014, 0.1], [0, 0.5]], 0.012), { color: 0x2e1a10, at: [t * postX + k, postH * (0.52 + k), 0], scale: [1, postH * 0.42, 1] });
			on(f, side, beam(rng, 0.35, 0.07, 0.03, 0.004), { color: PALETTE.iron, at: [t * postX, postH - (low ? 0.22 : 0.62), 0.008] });
			for (const k of [-0.1, 0.1]) on(f, side, stud(), { color: 0x7a7476, at: [t * postX + k, postH - (low ? 0.22 : 0.62), 0.022], scale: [0.024, 0.024, 0.024] });
		}
		if (low) {
			// Gateposts end in a weathered cap.
			f.add(block(rng, 0.4, 0.08, depth + 0.08, 0.03), { color: PALETTE.timberDark, top: 0x8e5a34, at: [s * postX, postH - 0.01, mid] });
			f.add(new CylinderGeometry(0.03, 0.27, 0.16, 4, 1, true, Math.PI / 4), { color: PALETTE.timber, top: 0xa8784a, at: [s * postX, postH + 0.145, mid], scale: [0.9, 1, 1.4] });
		} else {
			// Knee braces up to the lintel, pegged.
			strut(f, [s * (w / 2 + 0.02), postH - 0.56, mid + 0.12], [s * (w / 2 - 0.46), postH + 0.04, mid + 0.12], 0.13, PALETTE.timber, 0x8e5a34);
		}
	}
	if (!low) {
		// The lintel, hewn from one trunk: deeper in the middle, its ends run past the posts.
		const half = w / 2 + 0.42;
		f.add(cutout([[-half, 0.04], [-half + 0.1, 0], [-w * 0.2, -0.03], [w * 0.2, -0.03], [half - 0.1, 0], [half, 0.04], [half - 0.03, 0.3], [w * 0.25, 0.37], [-w * 0.25, 0.37], [-half + 0.03, 0.3]], depth + 0.06), { color: PALETTE.timber, top: 0x9a6a3e, tint: 0.09, at: [0, postH, mid] });
		for (const face of [0, Math.PI]) for (const s of [-1, 1]) on(f, { yaw: face, out: depth / 2 + 0.03, cz: mid }, new CylinderGeometry(0.035, 0.04, 0.05, 6), { color: 0xb8864e, at: [s * postX, postH + 0.15, 0.01], rx: Math.PI / 2 });
	}
	const frame = new Group();
	frame.name = 'kit:door-frame';
	frame.add(f.build('kit:door-frame:mesh'));

	const leafH = low ? 0.9 : 2.3;
	const l = new Parts(seed + 1);
	const planks = cuts(l.rng, 0, w, 0.29, false, 0.1);
	for (const [i, [a, b]] of planks.entries()) {
		// Tops rise to the middle of the leaf.
		const t = (a + b) / 2 / w;
		const tall = leafH - 0.03 - (low ? 0.16 : 0.1) * Math.abs(t * 2 - 1) - l.rng.next() * 0.025;
		l.add(beam(l.rng, b - a - 0.02, tall, 0.11, 0.005), { color: i % 2 ? 0x5e3a22 : pick(l.rng, [PALETTE.timberDark, 0x553320]), top: PALETTE.timber, tint: 0.09, at: [(a + b) / 2, tall / 2 + 0.01, 0] });
	}
	for (const face of [0, Math.PI]) {
		const side: Face = { yaw: face, out: 0.055, cx: w / 2 };
		const s = face ? -1 : 1;
		for (const y of [0.24, leafH - (low ? 0.36 : 0.42)]) {
			// Strap hinge: broad at the post, ending in a spear point.
			const strap: [number, number][] = [[-w * 0.49, -0.055], [w * 0.22, -0.035], [w * 0.24, -0.075], [w * 0.38, 0], [w * 0.24, 0.075], [w * 0.22, 0.035], [-w * 0.49, 0.055]];
			on(l, side, cutout(s < 0 ? strap.map(([x, q]): [number, number] => [-x, q]).reverse() : strap, 0.025), { color: PALETTE.iron, top: 0x5e595c, at: [0, y, 0.012] });
			for (const k of [-0.42, -0.16, 0.1]) on(l, side, stud(), { color: 0x7a7476, at: [s * k * w, y, 0.024], scale: [0.024, 0.024, 0.024] });
		}
		// The ring hangs clear of the straps, between them on a low gate.
		const ringY = low ? 0.36 : leafH * 0.5;
		on(l, side, new CylinderGeometry(0.07, 0.07, 0.02, 7), { color: PALETTE.iron, at: [s * w * 0.35, ringY + 0.05, 0.01], rx: Math.PI / 2 });
		on(l, side, new TorusGeometry(0.075, 0.016, 4, 10), { color: 0x6a6466, at: [s * w * 0.35, ringY - 0.01, 0.034] });
	}
	const leaf = new Group();
	leaf.name = 'kit:door-leaf';
	leaf.add(l.build('kit:door-leaf:mesh'));
	return { frame, leaf };
}

/** A rough-sawn plank for signposts and barricades: splintered ends, split grain, a nail near each. */
export function plank({ w, h = 0.22, d = 0.12, seed = 1 }: { w: number; h?: number; d?: number; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const flat = d > h;
	p.add(board(rng, w, h, d, Math.min(0.12, w * 0.06)), { color: 0x8a5a36, top: 0xa87a4a, tint: 0.12 });
	// Splits and a knot, on the side it shows: up for a floorboard, forwards for the rest.
	const wide = flat ? d : h;
	const lift = (flat ? h : d) / 2;
	const mark = (geo: BufferGeometry, color: number, x: number, y: number, sx = 1, sy = 1) => p.add(geo, { color, tint: 0.02, at: flat ? [x, lift, -y] : [x, y, lift], rot: flat ? [-Math.PI / 2, 0, 0] : [0, 0, 0], scale: [sx, sy, 1] });
	for (const s of [-1, 1]) mark(cutout([[-0.5, 0], [-0.1, -0.5], [0.5, 0.1], [0, 0.5]], 0.008), 0x4e2f1c, s * w * (0.18 + rng.next() * 0.1), jig(rng, wide * 0.25), w * 0.26, 0.022);
	// The knot stands a little prouder than the splits it may cross.
	mark(new CylinderGeometry(0.4, 0.5, 0.013, 6).rotateX(Math.PI / 2), 0x5a3620, jig(rng, w * 0.12), jig(rng, wide * 0.15), 0.09, 0.055);
	for (const s of [-1, 1]) p.add(stud(), { color: PALETTE.iron, at: [(s * w) / 2.4, 0, d / 2 - 0.002], scale: [0.03, 0.03, 0.03] });
	return wrap('kit:plank', p);
}

/** The signpost's post, `h` tall: a crooked trunk wedged with stones, a carved cap and a rope where the arms hang. */
export function signpost({ h, seed = 1 }: { h: number; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	// Bark on below, pared to clean wood above, where the arms are pegged.
	const pare = h * 0.42;
	addBark(p, lie([0, 0, 0], [0, 0, -0.012]), { length: pare, from: 0.125, to: 0.11, plates: 8, rows: 3, torn: 0.05 });
	p.add(tapered([[0, pare - 0.03, 0], [-0.015, h * 0.7, 0.01], [0, h, 0]], 0.1, 0.085, 5, 8), { color: 0x7a4e30, top: 0xa87648, tint: 0.12 });
	// A row of notches cut round it, and splits where it dried.
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		on(p, { yaw: a, out: 0.096 }, cutout([[-0.5, 0], [0, -0.5], [0.5, 0], [0, 0.5]], 0.008), { color: 0x3a2416, tint: 0, at: [0, pare + 0.12, 0], scale: [0.045, 0.09, 1] });
	}
	for (const [a, y, l] of [[0.3, 0.5, 0.2], [-0.7, 0.72, 0.16], [1.5, 0.6, 0.18]] as const) on(p, { yaw: a, out: 0.088 }, cutout([[-0.5, 0], [0, -0.5], [0.5, 0.1], [0, 0.5]], 0.01), { color: 0x3a2416, tint: 0, at: [0, h * y + 0.1, 0], scale: [0.018, h * l, 1] });
	// A carved finial over a rope binding.
	p.add(new LatheGeometry([[0.1, 0], [0.135, 0.015], [0.135, 0.045], [0.07, 0.075], [0.06, 0.095], [0.088, 0.13], [0.075, 0.17], [0.001, 0.215]].map(([r, y]) => new Vector2(r, y)), 8), { color: PALETTE.timber, top: 0xc08c54, at: [0, h - 0.02, 0], tint: 0.1 });
	lashing(p, [0, h - 0.06, 0], 0.1, 3);
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2 + jig(rng, 0.2);
		p.add(block(rng, 0.17, 0.12 + rng.next() * 0.07, 0.14, 0.035), { color: pick(rng, STONES), top: PALETTE.stone, at: [Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17], rot: [0, a, 0] });
	}
	return wrap('kit:signpost', p);
}

/** One arm of the signpost, cut to a point, reaching from its post along +z. */
export function signArm({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const j = () => jig(rng, 0.015);
	// Drawn along x, then turned to +z.
	p.add(cutout([[0.02 + j(), -0.13], [1.24, -0.14], [1.24, -0.23], [1.62, 0], [1.24, 0.23], [1.24, 0.14], [0.02 + j(), 0.13], [0.09, 0.05], [-0.02, -0.03]], 0.11), { color: 0x8a5a36, top: 0xa87a4a, tint: 0.12, rot: [0, -Math.PI / 2, 0] });
	for (const s of [-1, 1]) {
		const f: Face = { yaw: (s * Math.PI) / 2, out: 0.055 };
		for (const [z, y, l] of [[0.5, 0.05, 0.5], [0.85, -0.06, 0.42]] as const) on(p, f, cutout([[-0.5, 0], [0, -0.5], [0.5, 0.1], [0, 0.5]], 0.008), { color: 0x4e2f1c, tint: 0.02, at: [-s * z, y, 0], scale: [l, 0.022, 1] });
		// The point is cut back to pale wood, with a chevron carved behind it.
		on(p, f, cutout([[1.29, -0.165], [1.56, 0], [1.29, 0.165]].map(([z, y]): [number, number] => [-s * z!, y!]), 0.012), { color: 0xc8965c, top: 0xe0b47c, tint: 0.04, at: [0, 0, 0] });
		on(p, f, cutout([[1.05, -0.1], [1.17, 0], [1.05, 0.1], [1.1, 0.1], [1.22, 0], [1.1, -0.1]].map(([z, y]): [number, number] => [-s * z!, y!]), 0.01), { color: 0x4e2f1c, tint: 0.02, at: [0, 0, 0] });
		for (const y of [-0.07, 0.07]) on(p, f, stud(), { color: PALETTE.iron, at: [-s * 0.14, y, 0], scale: [0.024, 0.024, 0.024] });
	}
	return wrap('kit:sign-arm', p);
}

/** The gate to the forest, over an opening `w` wide: two gnarled trunks grown together above it, in leaf. Stands on z = 0. */
export function forestGate({ w, seed = 1 }: { w: number; seed?: number }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const postH = 3.3;
	const x = w / 2 + 0.55;
	for (const s of [-1, 1]) {
		const trunk: V3[] = [[s * (x + 0.05), -0.05, 0], [s * (x + 0.08), 0.9, 0.05], [s * (x - 0.05), 1.9, -0.04], [s * (x + 0.02), postH, 0]];
		p.add(tapered(trunk, 0.27, 0.19, 7, 8), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12 });
		// Ridges of bark, winding up, and roots gripping the ground.
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			p.add(tapered(trunk.map(([tx, ty, tz], k): V3 => [tx + Math.sin(a + k * 0.35) * (0.25 - k * 0.022), ty + 0.06, tz + Math.cos(a + k * 0.35) * (0.25 - k * 0.022)]), 0.06, 0.035, 6, 4), { color: PALETTE.barkDark, top: 0x7e5638, tint: 0.14 });
			p.add(tapered([[s * x + Math.sin(a) * 0.16, 0.3, Math.cos(a) * 0.16], [s * x + Math.sin(a) * 0.34, 0.1, Math.cos(a) * 0.3], [s * x + Math.sin(a) * 0.52, -0.02, Math.cos(a) * 0.42]], 0.09, 0.02, 3, 5), { color: PALETTE.barkDark, top: PALETTE.bark });
		}
	}
	// Two boughs twist round each other across the top.
	const reach = w / 2 + 1;
	for (const k of [0, 1]) {
		const line: V3[] = Array.from({ length: 7 }, (_, i) => {
			const t = i / 6;
			const a = t * Math.PI * 3 + k * Math.PI;
			return [-reach + t * reach * 2, postH - 0.2 + Math.sin(t * Math.PI) * 0.16 + Math.sin(a) * 0.1, Math.cos(a) * 0.1];
		});
		p.add(tapered(k ? line.reverse() : line, 0.17, 0.1, 14, 6), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12 });
	}
	// Leaves over both shoulders and heaped on the middle, and vines hanging clear of heads.
	for (const s of [-1, 1]) foliage(p, [s * x, postH + 0.3, 0], [0.72, 0.55, 0.62], 46, 0.34);
	foliage(p, [0, postH + 0.36, 0], [1.25, 0.6, 0.65], 74, 0.36);
	for (const vx of [-w * 0.42, -w * 0.2, w * 0.27, w * 0.45]) {
		const drop = 0.4 + rng.next() * 0.45;
		p.add(tapered([[vx, postH - 0.1, 0.12], [vx + jig(rng, 0.06), postH - drop * 0.6, 0.16], [vx + jig(rng, 0.08), postH - 0.1 - drop, 0.13]], 0.02, 0.008, 3, 3), { color: PALETTE.leafDark });
		foliage(p, [vx, postH - 0.1 - drop * 0.75, 0.14], [0.1, 0.18, 0.08], 5, 0.17);
	}
	return wrap('kit:forest-gate', p);
}

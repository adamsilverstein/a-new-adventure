import type { Rect } from '../ground';
import { hash2, noise2 } from './field';

/**
 * Where the ground really gives out round water and pits. A room's holes are plain
 * rectangles, and everything that falls, floats or walks keeps to those. What is drawn
 * wanders: earth hangs over the edge, corners are worn round, and the bank breaks down
 * to the water or into the dark.
 *
 * Over a drop the drawn ground only ever reaches inwards, and never past `OVERHANG`,
 * which the heir can stand on without falling. So ground that is drawn always holds.
 */

export interface Shore {
	/** `deep`: water to fall into. `ford`: water to wade. `pit`: a dry drop. */
	kind: 'deep' | 'ford' | 'pit';
	/** The opening, as rectangles that don't overlap. */
	area: readonly Rect[];
	/** Shallows this opens out of: the edge there is under water. */
	ford?: readonly Rect[];
	/** Openings it runs on into, with no edge between. */
	joined?: readonly Rect[];
	/** How deep each rectangle of a pit's `area` goes, metres. */
	depths?: readonly number[];
	/** Boards laid across it, whose ends need a straight edge. */
	decks?: readonly Rect[];
}

/** A stretch of drawn edge. `over`: what stands behind it. */
export interface ShoreLine {
	x0: number;
	z0: number;
	x1: number;
	z1: number;
	kind: Shore['kind'];
	over: 'ground' | 'ford';
}

/** Furthest the drawn ground reaches over a drop, metres: short of world/'s FALL_MARGIN, where the heir falls (tested). */
export const OVERHANG = 0.27;
/** Least it reaches: within 0.2 m of where the heir falls, so the drop is where it looks to be. */
const LEAST = 0.1;
/** The same under the ends of boards, which hide the edge. */
const UNDER_BOARDS = 0.03;
/** Furthest a bank wanders into shallows, which hold the heir either way. */
const WADE = 0.62;
/** How round corners are worn, metres. */
const ROUND = { deep: 0.8, ford: 1.5, pit: 0.6 } as const;
/** Shallows shorter than this both ways are a small pool: worn and wandering like the rest, its bank would close over it from all four sides. */
const POOL = 2;
/** The most of a small pool's shorter side that a worn corner takes. */
const POOL_ROUND = 0.4;
/** The most of its shorter side that a bank reaches in. */
const REACH = { deep: 0.18, ford: 0.32, pit: 0.18, pool: 0.12 } as const;
const CELL = 0.3;
/** Water's surface in a ford, metres. */
export const FORD_LEVEL = -0.06;

interface Edge {
	/** True for an edge along x. */
	ns: boolean;
	at: number;
	from: number;
	to: number;
	/** Which way the opening lies from the edge. */
	in: 1 | -1;
	over: 'ground' | 'ford';
}

const EPS = 1e-4;
const inside = (r: Rect, x: number, z: number, by = 0) => Math.abs(x - r.x) <= r.w / 2 + by && Math.abs(z - r.z) <= r.d / 2 + by;

/** The opening's straight edges, cut where what stands behind them changes. The room's own boundary is no edge: water and ditches run on under it. */
function edgesOf(s: Shore, w: number, d: number): Edge[] {
	const out: Edge[] = [];
	const all = [...s.area, ...(s.ford ?? []), ...(s.joined ?? [])];
	const marks = { x: all.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]), z: all.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]) };
	for (const r of s.area) {
		for (const ns of [true, false]) {
			for (const side of [-1, 1] as const) {
				const at = ns ? r.z + (side * r.d) / 2 : r.x + (side * r.w) / 2;
				if (Math.abs(at) > (ns ? d : w) / 2 - EPS) continue;
				const [a, b] = ns ? [r.x - r.w / 2, r.x + r.w / 2] : [r.z - r.d / 2, r.z + r.d / 2];
				const cuts = [a, ...marks[ns ? 'x' : 'z'].filter((m) => m > a + EPS && m < b - EPS).sort((p, q) => p - q), b];
				for (let i = 0; i < cuts.length - 1; i++) {
					const [from, to] = [cuts[i]!, cuts[i + 1]!];
					if (to - from < EPS) continue;
					const mid = (from + to) / 2;
					const [x, z] = ns ? [mid, at + side * 0.01] : [at + side * 0.01, mid];
					if ([...s.area, ...(s.joined ?? [])].some((o) => inside(o, x, z))) continue;
					out.push({ ns, at, from, to, in: side === 1 ? -1 : 1, over: s.ford?.some((o) => inside(o, x, z)) ? 'ford' : 'ground' });
				}
			}
		}
	}
	return out;
}

/** Drawn ground where this is over 0, for a point in the opening: how far the ground reaches there, less how far in the point is. */
export function shoreAt(s: Shore, w: number, d: number, seed: number): (x: number, z: number) => { reach: number; over: 'ground' | 'ford' } {
	const edges = edgesOf(s, w, d);
	const most = s.kind === 'ford' ? WADE : OVERHANG;
	return (x, z) => {
		let near = Infinity;
		let over: Edge['over'] = 'ground';
		let dx = Infinity;
		let dz = Infinity;
		for (const e of edges) {
			const [along, across] = e.ns ? [x, (z - e.at) * e.in] : [z, (x - e.at) * e.in];
			const past = Math.max(e.from - along, along - e.to, 0);
			const dist = past === 0 ? Math.abs(across) : Math.hypot(past, across);
			if (dist < near - EPS || (dist < near + EPS && e.over === 'ground')) {
				near = Math.min(near, dist);
				over = e.over;
			}
			if (past > EPS || across < -EPS) continue;
			if (e.ns) dz = Math.min(dz, across);
			else dx = Math.min(dx, across);
		}
		// A cell further than the boards, so that no facet under them has a wandering corner.
		const straight = s.decks?.some((r) => inside(r, x, z, CELL + 0.02));
		const here = s.area.find((r) => inside(r, x, z, EPS)) ?? s.area[0]!;
		const pool = s.kind === 'ford' && Math.max(here.w, here.d) < POOL;
		const short = Math.min(here.w, here.d);
		const round = pool ? Math.min(ROUND.ford, short * POOL_ROUND) : ROUND[s.kind];
		// A narrow stretch keeps most of its width.
		const wide = straight ? UNDER_BOARDS : Math.min(most, short * REACH[pool ? 'pool' : s.kind]);
		// Long lazy bends with a ragged edge on them.
		const n = noise2(x, z, 1.9, seed + 71) * 0.72 + noise2(x, z, 0.55, seed + 72) * 0.36 - 0.04;
		const least = straight ? UNDER_BOARDS : LEAST;
		const reach = least + Math.max(0, wide - least) * Math.min(1, Math.max(0, n * 1.5 - 0.25));
		let depth = near;
		if (!straight && dx < round && dz < round) depth = Math.min(depth, round - Math.hypot(round - dx, round - dz));
		return { reach: Math.min(reach - depth, straight ? UNDER_BOARDS - near : most - near), over };
	};
}

export interface LaidShore {
	/** Facets of ground (or ford, `over`) reaching in over the edge, as x, z of three corners. */
	caps: { at: readonly [number, number, number, number, number, number]; over: 'ground' | 'ford' }[];
	/** The line where it gives out. The opening is on the right, going from (x0, z0) to (x1, z1) and seen from above. */
	lines: ShoreLine[];
	/** Which way the opening lies from a point on the line, as a unit vector. */
	into(x: number, z: number): { x: number; z: number };
}

/** Work out one opening's drawn edge on a grid whose lines run through every edge, so that its facets meet the floor exactly. */
export function layShore(s: Shore, w: number, d: number, seed: number): LaidShore {
	const at = shoreAt(s, w, d, seed);
	const caps: LaidShore['caps'] = [];
	const lines: ShoreLine[] = [];
	const cuts = (lo: number, hi: number, marks: number[]) => {
		const m = [...new Set([lo, hi, ...marks.filter((v) => v > lo && v < hi)].map((v) => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
		return m.flatMap((v, i) => {
			if (i === m.length - 1) return [v];
			const n = Math.max(1, Math.round((m[i + 1]! - v) / CELL));
			return Array.from({ length: n }, (_, k) => v + ((m[i + 1]! - v) * k) / n);
		});
	};
	const xs = cuts(-w / 2, w / 2, s.area.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]));
	const zs = cuts(-d / 2, d / 2, s.area.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]));
	const known = new Map<number, ReturnType<typeof at>>();
	const node = (i: number, j: number) => {
		const k = j * xs.length + i;
		let v = known.get(k);
		if (!v) known.set(k, (v = at(xs[i]!, zs[j]!)));
		return { x: xs[i]!, z: zs[j]!, f: v.reach, over: v.over };
	};
	type Node = ReturnType<typeof node>;
	const meet = (p: Node, q: Node): [number, number] => {
		const t = p.f / (p.f - q.f);
		return [p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t];
	};
	const facet = (...tri: [Node, Node, Node]) => {
		const dry = tri.filter((n) => n.f > 0);
		if (!dry.length) return;
		const over = dry.some((n) => n.over === 'ground') ? 'ground' : 'ford';
		// Turned so that the odd one out comes first.
		const odd = dry.length === 1 ? tri.findIndex((n) => n.f > 0) : dry.length === 2 ? tri.findIndex((n) => n.f <= 0) : 0;
		const [a, b, c] = [tri[odd]!, tri[(odd + 1) % 3]!, tri[(odd + 2) % 3]!];
		if (dry.length === 3) {
			caps.push({ at: [a.x, a.z, b.x, b.z, c.x, c.z], over });
			return;
		}
		const p = meet(a, b);
		const q = meet(a, c);
		const line = { kind: s.kind, over } as const;
		if (dry.length === 1) {
			caps.push({ at: [a.x, a.z, ...p, ...q], over });
			lines.push({ x0: p[0], z0: p[1], x1: q[0], z1: q[1], ...line });
		} else {
			caps.push({ at: [...p, b.x, b.z, c.x, c.z], over }, { at: [...p, c.x, c.z, ...q], over });
			lines.push({ x0: q[0], z0: q[1], x1: p[0], z1: p[1], ...line });
		}
	};
	for (let j = 0; j < zs.length - 1; j++) {
		for (let i = 0; i < xs.length - 1; i++) {
			const mx = (xs[i]! + xs[i + 1]!) / 2;
			const mz = (zs[j]! + zs[j + 1]!) / 2;
			if (!s.area.some((r) => inside(r, mx, mz))) continue;
			const [a, b, c, e] = [node(i, j), node(i + 1, j), node(i, j + 1), node(i + 1, j + 1)];
			// Counter-clockwise from above, as the floor's facets are.
			if (hash2(i, j, seed + 73) < 0.5) {
				facet(a, c, e);
				facet(a, e, b);
			} else {
				facet(a, c, b);
				facet(b, c, e);
			}
		}
	}
	return {
		caps,
		lines,
		into(x, z) {
			const e = 0.06;
			const gx = at(x - e, z).reach - at(x + e, z).reach;
			const gz = at(x, z - e).reach - at(x, z + e).reach;
			const l = Math.hypot(gx, gz) || 1;
			return { x: gx / l, z: gz / l };
		},
	};
}

/** One step down a bank: how far out from the lip, how far down, and its colour there. */
interface Step {
	out: number;
	y: number;
	colour: number;
}

/** How each kind of edge breaks down: pale at the lip, so the edge shows from across the room, and darker with every step. */
const BANK = {
	ground: {
		deep: [
			{ out: 0, y: 0, colour: 0xd8c394 },
			{ out: 0.025, y: -0.07, colour: 0x8a7050 },
			{ out: 0.06, y: -0.17, colour: 0x4a3a34 },
			{ out: 0.12, y: -0.6, colour: 0x1c1c26 },
			// On down past the water under the bridge, which lies lowest, or the backdrop shows between them.
			{ out: 0.14, y: -1.9, colour: 0x0c0c14 },
		],
		ford: [
			{ out: 0, y: 0, colour: 0xc0ab80 },
			{ out: 0.12, y: -0.04, colour: 0x8f7d62 },
			{ out: 0.3, y: -0.14, colour: 0x4c5148 },
		],
		// Black from just below the rim, and steep all the way: a lit wall or ledge reads as something to walk on, not a drop.
		pit: [
			{ out: 0, y: 0, colour: 0x8d7049 },
			{ out: 0.02, y: -0.07, colour: 0x4a3628 },
			{ out: 0.05, y: -0.2, colour: 0x0f0b0c },
			{ out: 0.12, y: -0.7, colour: 0x07060a },
			{ out: 0.24, y: -1.5, colour: 0x050409 },
			{ out: 0.36, y: -2.6, colour: 0x050409 },
		],
	},
	ford: {
		deep: [
			{ out: 0, y: FORD_LEVEL, colour: 0xa8d0b8 },
			{ out: 0.03, y: -0.1, colour: 0x4f8a86 },
			{ out: 0.1, y: -0.6, colour: 0x12303c },
			{ out: 0.12, y: -1.9, colour: 0x0a1a22 },
		],
	},
} as const satisfies Record<string, Partial<Record<Shore['kind'], readonly Step[]>>>;

/** The steps down from a line. */
export function bankSteps(line: Pick<ShoreLine, 'kind' | 'over'>): readonly Step[] {
	return line.over === 'ford' ? BANK.ford.deep : BANK.ground[line.kind];
}

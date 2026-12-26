import type { Rng } from '@core/rng';
import { BoxGeometry, CylinderGeometry, type Group, OctahedronGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { lumpy, Parts } from '../parts';
import { courses, cuts, MORTAR, moss, STONES } from './masonry';
import { batten, beam, block, cutout, type Face, foliage, ivy, jig, leaf, on, pick, sleeve, Soup, type V3, wrap } from './shapes';

/** How a stretch of wall is finished along its top. */
type Crest = 'caps' | 'tiles' | 'raised' | 'broken';
/** The one big thing on a stretch's face. */
type Dressing = 'ivy' | 'roses' | 'espalier' | 'plaster' | 'timbers' | 'tapestry' | 'plain';

interface Stretch {
	a: number;
	b: number;
	crest: Crest;
	dressing: Dressing;
}

const CLAY = [PALETTE.roof, 0xb95234, 0x9c4029, 0xc4633f];
const CAPS = [0xc8bcae, 0xbcae9c, 0xb4aa9e];
const ROSES = [0xd8475a, 0xf0e6d8, 0xe88a9a];
/** Half a pier's width, and how far it stands out from the wall: less than the ivy does. */
const PIER = 0.33;
const PIER_PROUD = 0.09;
/** How much higher a raised stretch stands, and how far a broken one has come down, metres. */
const RAISED = 0.42;
const FALLEN = 0.62;

/** `list` in a seeded order. */
function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const k = Math.floor(rng.next() * (i + 1)) % (i + 1);
		[out[i], out[k]] = [out[k]!, out[i]!];
	}
	return out;
}

/** Cut a wall into stretches of uneven length, no two neighbours finished or dressed alike. */
function stretches(rng: Rng, len: number, tall: boolean, indoor: boolean): Stretch[] {
	const n = Math.max(1, Math.round(len / (tall ? 4.6 : 5.5)));
	const spans = cuts(rng, -len / 2, len, len / n, false, 0.24);
	const crests = shuffled<Crest>(rng, tall && !indoor ? ['tiles', 'broken', 'raised', 'caps'] : ['caps']);
	const dressings = shuffled<Dressing>(rng, indoor ? ['timbers', 'tapestry', 'plaster', 'plain'] : ['ivy', 'roses', 'plaster', 'espalier', 'plain']);
	return spans.map(([a, b], i) => {
		// A short stretch has no room for a gap or a rise, and an end one meets a corner or a door.
		const crest = b - a < 2.2 || (crests[i % crests.length] === 'broken' && (i === 0 || i === n - 1)) ? 'caps' : crests[i % crests.length]!;
		return { a, b, crest, dressing: tall && b - a > 1.6 ? dressings[i % dressings.length]! : 'plain' };
	});
}

/**
 * A boundary wall of the village, filling its footprint: coursed stone between piers, each stretch with its own top
 * and its own face, so that no two walls match. `bare` leaves off the side nobody sees, as in `stoneWall`.
 * A low wall (the south one, which the camera looks over) keeps to caps, piers and flowers.
 */
export function yardWall({ w, d, h, seed = 1, bare, indoor = false }: Footprint & { bare?: 'east' | 'west'; indoor?: boolean }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const thick = along ? d : w;
	const tall = h > 1.2;
	const setBack = along || !bare ? 0 : bare === 'east' ? -0.015 : 0.015;
	const yaw = along ? 0 : Math.PI / 2;
	const front: Face = { yaw, out: thick / 2 };
	const back: Face = { yaw: yaw + Math.PI, out: thick / 2 };
	/** The side a room's heir sees: +z or +x, or -x on the room's east wall. Across the face runs backwards on `back`. */
	const inner = bare === 'east' ? back : front;
	const across = (t: number) => (inner === back ? -t : t) * (along ? 1 : -1);
	/** Where `t` along the wall is, `o` out from its middle. */
	const place = (t: number, y: number, o = 0): V3 => (along ? [t, y, o] : [o, y, t]);
	const course = tall ? 0.46 : 0.3;

	const runs = stretches(rng, len, tall, indoor);
	const half = len / 2;
	const piers = runs.slice(1).map((r) => r.a);
	for (const { a, b, crest, dressing } of runs) {
		const top = crest === 'raised' ? h + RAISED : crest === 'broken' ? h - FALLEN : h;
		const mid = (a + b) / 2;
		const long = b - a;
		p.add(new BoxGeometry(along ? long : thick - Math.abs(setBack), top, along ? thick : long), { color: MORTAR, top: 0x6a6058, at: along ? [mid, top / 2, 0] : [setBack / 2, top / 2, mid], tint: 0.03 });
		// The stones stop where the piers stand.
		const from = a === -half ? a : a + PIER;
		const to = b >= half - 1e-6 ? b : b - PIER;
		const [t0, t1] = [across(from), across(to)].sort((x, y) => x - y) as [number, number];
		courses(p, inner, { t0, t1, y0: 0, y1: top, course, stone: tall ? 0.82 : 0.7 });
		if (crest === 'broken') tumble(p, place, along, from, to, top, thick, h);
		else if (crest === 'caps') capRow(p, place, along, from, to, top, thick, !tall && !indoor);
		else coping(p, place, along, from, to, top, thick);
		const face = { p, f: inner, t: across(mid), wide: to - from, h };
		if (dressing === 'ivy') {
			const wide = Math.min(2.6, face.wide * 0.75);
			ivy(p, inner, { t: face.t + jig(rng, 0.4), y: Math.min(top, h) - 0.02, w: wide, h: h * (0.55 + rng.next() * 0.25), n: Math.round(wide * 30) });
		} else if (dressing === 'roses') roses(face);
		else if (dressing === 'espalier') espalier(face);
		else if (dressing === 'plaster') plaster(face);
		else if (dressing === 'timbers') timbers(face);
		else if (dressing === 'tapestry') tapestry(face);
	}
	// The ends, which show where a wall stops at a door.
	for (const s of [1, -1]) {
		if (!along && s < 0 && len >= 2.5) continue;
		const last = s > 0 ? runs[runs.length - 1]! : runs[0]!;
		const top = last.crest === 'raised' ? h + RAISED : last.crest === 'broken' ? h - FALLEN : h;
		courses(p, { yaw: yaw + (s * Math.PI) / 2 * (along ? 1 : -1), out: half }, { t0: -thick / 2, t1: thick / 2, y0: 0, y1: top, course, stone: 0.6 });
	}
	const finial = rng.next() < 0.5;
	for (const t of piers) pier(p, place, inner, across(t), t, h + (tall ? RAISED + 0.1 : 0.14), thick, tall, finial);
	return wrap('kit:yard-wall', p);
}

type Place = (t: number, y: number, o?: number) => V3;

/** Worn capstones, some mossy; one or two gone from a low wall, with flowers growing in the gap. */
function capRow(p: Parts, place: Place, along: boolean, a: number, b: number, h: number, thick: number, flowers: boolean): void {
	const { rng } = p;
	const row = cuts(rng, a, b - a, 0.95, false, 0.2);
	const gap = flowers && row.length > 3 ? 1 + Math.floor(rng.next() * (row.length - 2)) : -1;
	row.forEach(([l, r], i) => {
		const t = (l + r) / 2;
		const s = r - l - 0.035;
		if (i === gap) {
			p.add(block(rng, along ? s : thick * 0.8, 0.07, along ? thick * 0.8 : s, 0.02), { color: 0x3a2a1c, top: 0x4e3a26, at: place(t, h) });
			for (let k = 0; k < 9; k++) tuft(p, place(t + jig(rng, s * 0.42), h + 0.04, jig(rng, thick * 0.3)), 0.22 + rng.next() * 0.1, k % 3 === 0 ? undefined : pick(rng, [0xf0d050, 0xf0f0e8, 0xc878a8]));
			return;
		}
		const deep = thick + 0.13 + jig(rng, 0.025);
		p.add(block(rng, along ? s : deep, 0.15 + rng.next() * 0.09, along ? deep : s, 0.05), { color: pick(rng, STONES), top: pick(rng, CAPS), at: place(t, h - 0.025 - rng.next() * 0.02), rot: [jig(rng, 0.025), jig(rng, 0.03), jig(rng, 0.025)] });
		if (rng.next() < 0.2) moss(p, place(t, h + 0.14, jig(rng, 0.1)), 0.16 + rng.next() * 0.14);
	});
}

/** A few blades, with a flower on top if `bloom` is given. */
function tuft(p: Parts, at: V3, size: number, bloom?: number): void {
	const { rng } = p;
	const turn = rng.next() * 6;
	for (let i = 0; i < 2; i++) p.add(leaf(), { color: PALETTE.leafDark, top: PALETTE.leafLight, at: [at[0], at[1] + size * 0.9, at[2]], rot: [-0.3, turn + i * 2.4, 0.2 - i * 0.4], scale: [size * 0.7, size, size] });
	if (bloom !== undefined) p.add(new OctahedronGeometry(0.055, 0), { color: bloom, tint: 0.12, at: [at[0], at[1] + size, at[2]], rot: [0.3, turn, 0] });
}

/** A little clay-tiled roof along the wall, like the houses'. */
function coping(p: Parts, place: Place, along: boolean, a: number, b: number, h: number, thick: number): void {
	const { rng } = p;
	const reach = thick / 2 + 0.14;
	const rise = 0.27;
	for (const [l, r] of cuts(rng, a, b - a, 0.36, false, 0.08)) for (const s of [1, -1]) {
		const drop = rng.next() * 0.025;
		const [t0, t1] = [l + 0.008, r - 0.008];
		const low = h - 0.02 - drop;
		const g = new Soup();
		const q = [place(t0, low, s * reach), place(t1, low, s * reach), place(t1, h + rise, 0), place(t0, h + rise, 0)] as const;
		const u = [place(t0, low - 0.06, s * reach), place(t1, low - 0.06, s * reach)] as const;
		// Along x the +z side winds one way; turning the wall, or crossing it, flips that.
		if ((s > 0) === along) g.quad(q[0], q[1], q[2], q[3]).quad(u[0], u[1], q[1], q[0]);
		else g.quad(q[3], q[2], q[1], q[0]).quad(q[0], q[1], u[1], u[0]);
		const green = rng.next() < 0.07;
		p.add(g.geometry(), { color: green ? 0x7a7a3a : pick(rng, CLAY), tint: 0.1 });
	}
	for (const [l, r] of cuts(rng, a, b - a, 0.5, false, 0.06)) {
		const size: V3 = along ? [r - l + 0.03, 0.12, 0.2] : [0.2, 0.12, r - l + 0.03];
		p.add(beam(rng, ...size, 0.012), { color: pick(rng, CLAY), top: 0xd8784e, at: place((l + r) / 2, h + rise + 0.02 + jig(rng, 0.008)) });
	}
}

/** The top of a wall that has come down: stones left standing in steps either side of a dip, green growing in it. */
function tumble(p: Parts, place: Place, along: boolean, a: number, b: number, base: number, thick: number, h: number): void {
	const { rng } = p;
	const dip = a + (b - a) * (0.35 + rng.next() * 0.3);
	for (const [l, r] of cuts(rng, a, b - a, 0.55, false, 0.2)) {
		const t = (l + r) / 2;
		const edge = t < dip ? (dip - t) / (dip - a) : (t - dip) / (b - dip);
		// Two courses at the sides, one, then none.
		const up = Math.min(h - base, Math.floor(edge * 3.2) * 0.22) + 0.1 + rng.next() * 0.08;
		const s = r - l - 0.03;
		const deep = thick * (0.88 + rng.next() * 0.1);
		p.add(block(rng, along ? s : deep, up, along ? deep : s, 0.05), { color: pick(rng, STONES), top: pick(rng, CAPS), tint: 0.09, at: place(t, base - 0.02), rot: [0, jig(rng, 0.05), 0] });
		if (rng.next() < 0.4) moss(p, place(t, base + up - 0.03, jig(rng, 0.08)), 0.16 + rng.next() * 0.1);
	}
	foliage(p, place(dip, base + 0.24), [0.42, 0.3, 0.34], 20, 0.3);
	for (let i = 0; i < 4; i++) tuft(p, place(dip + jig(rng, 0.8), base + 0.16, jig(rng, 0.12)), 0.3, i % 2 ? 0xf0d050 : undefined);
}

/** A square pier over a joint: stones, a wide cap, and a ball or a point on it. */
function pier(p: Parts, place: Place, f: Face, t: number, u: number, h: number, thick: number, tall: boolean, ball: boolean): void {
	const { rng } = p;
	const deep = thick + PIER_PROUD * 2;
	const wide = PIER * 2;
	const along = Math.abs(Math.sin(f.yaw)) < 0.5;
	p.add(sleeve(along ? wide : deep, h, along ? deep : wide), { color: MORTAR, at: place(u, h / 2) });
	const face = { t0: t - PIER, t1: t + PIER, y0: 0, y1: h, course: tall ? 0.38 : 0.25, stone: 0.45, proud: 0.04 };
	courses(p, { ...f, out: deep / 2 }, face);
	// Its sides show above the wall and where it stands proud of it.
	const low = tall ? h - 0.62 : 0;
	const at = place(u, 0);
	for (const s of [1, -1]) {
		if (!along && s < 0) continue;
		const yaw = along ? (s * Math.PI) / 2 : 0;
		courses(p, { yaw, out: PIER, cx: at[0], cz: at[2] }, { t0: -deep / 2, t1: deep / 2, y0: low, y1: h, course: 0.3, stone: 0.4, proud: 0.03 });
	}
	if (tall && !along) {
		// Corner stones wrap the edge the camera sees down the side of a room: bare, it is a thin dark line like a stick against the wall.
		const rows = Math.max(1, Math.round((h - 0.62) / 0.38));
		const row = (h - 0.62) / rows;
		const reach = PIER_PROUD + 0.05;
		for (let i = 0; i < rows; i++) {
			p.add(new BoxGeometry(reach, row - 0.03, 0.12), { color: pick(rng, STONES), tint: 0.05, at: place(u + PIER - 0.02, (i + 0.5) * row, Math.sin(f.yaw) * (thick / 2 + reach / 2 - 0.005)) });
		}
	}
	const cap = (x: number, high: number, y: number) => p.add(block(rng, (along ? wide : deep) + x, high, (along ? deep : wide) + x, 0.045), { color: pick(rng, STONES), top: pick(rng, CAPS), at: place(u, y) });
	cap(0.2, 0.15, h - 0.01);
	if (!tall) {
		p.add(lumpy(new SphereGeometry(0.17, 7, 5), 0.05, 3), { color: STONES[0]!, top: CAPS[0]!, at: place(u, h + 0.26) });
		return;
	}
	cap(-0.12, 0.12, h + 0.13);
	if (ball) p.add(lumpy(new SphereGeometry(0.24, 8, 6), 0.05, 3), { color: STONES[0]!, top: CAPS[0]!, at: place(u, h + 0.44) });
	else p.add(new CylinderGeometry(0.03, 0.36, 0.42, 4), { color: STONES[1]!, top: CAPS[0]!, at: place(u, h + 0.45), rot: [0, Math.PI / 4, 0] });
}

interface Dress {
	p: Parts;
	f: Face;
	/** The stretch's middle and width on the face. */
	t: number;
	wide: number;
	h: number;
}

/** A climbing rose on a lattice of laths. */
function roses({ p, f, t, wide, h }: Dress): void {
	const { rng } = p;
	const w = Math.min(2, wide * 0.7);
	const high = h * 0.74;
	for (let i = 0; i <= 3; i++) on(p, f, batten(rng, 0.06, high, 0.05, 0.006), { color: 0x8a6a48, top: 0xb08a5e, at: [t - w / 2 + (i * w) / 3, high / 2, 0.06] });
	for (let i = 0; i < 4; i++) on(p, f, batten(rng, w + 0.2, 0.06, 0.04, 0.006), { color: 0x8a6a48, top: 0xb08a5e, at: [t, 0.45 + (i * (high - 0.6)) / 3, 0.11], rz: jig(rng, 0.02) });
	// Two stems from the ground, leafing out over the lattice.
	const n = 46;
	for (let i = 0; i < n; i++) {
		const v = (i + 0.5) / n;
		const y = 0.15 + v * (high - 0.05);
		const x = jig(rng, w * (0.2 + 0.4 * v));
		const s = 0.2 + rng.next() * 0.1;
		on(p, f, leaf(), { color: pick(rng, [PALETTE.leafDark, 0x3c7430, 0x2f5f2c]), top: PALETTE.leaf, at: [t + x, y + s, 0.17 + rng.next() * 0.05], scale: [s, s, s], rz: jig(rng, 1), rx: -0.35, ry: jig(rng, 0.4) });
	}
	const bloom = pick(rng, ROSES);
	for (let i = 0; i < 17; i++) {
		const v = Math.sqrt((i + 0.5) / 17);
		const r = 0.075 + rng.next() * 0.035;
		on(p, f, new OctahedronGeometry(r, 0), { color: bloom, tint: 0.16, at: [t + jig(rng, w * (0.2 + 0.36 * v)), 0.3 + v * (high - 0.15), 0.27], rz: rng.next() * 3, rx: 0.4 });
	}
}

/** A fruit tree trained flat along the wall: a trunk, level arms, apples. */
function espalier({ p, f, t, wide, h }: Dress): void {
	const { rng } = p;
	const w = Math.min(3.2, wide * 0.85);
	const high = h * 0.8;
	on(p, f, beam(rng, 0.13, high, 0.12, 0.02), { color: 0x4e3826, top: 0x74573a, at: [t, high / 2, 0.08] });
	for (let k = 0; k < 3; k++) {
		const y = high * (0.38 + k * 0.28);
		const arm = (w / 2) * (1 - k * 0.14);
		for (const s of [-1, 1]) {
			on(p, f, beam(rng, arm, 0.075, 0.08, 0.014), { color: 0x5a4230, top: 0x7c6044, at: [t + (s * arm) / 2, y, 0.08], rz: s * 0.04 });
			const n = Math.round(arm * 9);
			for (let i = 0; i < n; i++) {
				const size = 0.2 + rng.next() * 0.09;
				on(p, f, leaf(), { color: pick(rng, [PALETTE.leafDark, 0x3c7430, PALETTE.leaf]), top: pick(rng, [PALETTE.leaf, PALETTE.leafLight]), at: [t + s * arm * ((i + 0.6) / n), y + size * (0.3 + rng.next() * 0.9), 0.14 + rng.next() * 0.06], scale: [size, size, size], rz: jig(rng, 1.1), rx: -0.4 });
			}
			for (let i = 0; i < 2; i++) on(p, f, lumpy(new SphereGeometry(0.075, 5, 4), 0.06, i + 2), { color: 0xb03a2a, top: 0xe0703a, at: [t + s * arm * (0.35 + i * 0.4 + jig(rng, 0.08)), y - 0.1, 0.2] });
		}
	}
}

/** Old limewash that has mostly come away: one ragged sheet still up, its lower edge eaten back in steps, and a scrap beside it. */
function plaster({ p, f, t, wide, h }: Dress): void {
	const { rng } = p;
	const w = Math.min(3.4, wide * 0.72);
	const side = rng.next() < 0.5 ? 1 : -1;
	const x = t + side * (wide - w) * 0.35;
	const top = h * 0.9;
	const n = 9;
	const low: [number, number][] = [];
	// It holds on longest at one end.
	for (let i = 0; i <= n; i++) {
		const u = i / n;
		const hang = h * (0.24 + 0.42 * (side > 0 ? u : 1 - u) + jig(rng, 0.07));
		low.push([-w / 2 + u * w + (i % n ? jig(rng, 0.09) : 0), top - hang]);
	}
	const high: [number, number][] = [];
	for (let i = 5; i >= 0; i--) high.push([-w / 2 + (i / 5) * w + (i % 5 ? jig(rng, 0.1) : jig(rng, 0.05)), top - rng.next() * 0.16]);
	const sheet = { color: 0xb9a37e, top: 0xe2d2ae, tint: 0.03 };
	on(p, f, cutout([...low, ...high], 0.05), { ...sheet, at: [x, 0, 0.055] });
	const s = 0.24 + rng.next() * 0.1;
	on(p, f, cutout([[-s, -s * 0.5], [s * 0.3, -s * 0.9], [s * 1.2, -s * 0.2], [s * 0.7, s * 0.6], [-s * 0.5, s * 0.8]], 0.05), { ...sheet, at: [x - side * w * 0.2, h * 0.22, 0.055] });
}

/** Posts and a plate shoring up an old indoor wall, braced at the top. */
function timbers({ p, f, t, wide, h }: Dress): void {
	const { rng } = p;
	const w = wide * 0.82;
	const wood = { color: PALETTE.timberDark, top: PALETTE.timber, tint: 0.1 };
	on(p, f, batten(rng, w + 0.3, 0.2, 0.2), { ...wood, at: [t, h - 0.24, 0.04] });
	for (const s of [-1, 0, 1]) {
		on(p, f, batten(rng, 0.19, h - 0.34, 0.16), { ...wood, at: [t + (s * w) / 2, (h - 0.34) / 2, 0.04] });
		if (s) on(p, f, batten(rng, 0.13, 0.85, 0.11), { ...wood, at: [t + s * (w / 2 - 0.32), h - 0.66, 0.05], rz: s * -0.8 });
	}
}

/** A faded hanging on a pole, its hem in rags. */
function tapestry({ p, f, t, wide, h }: Dress): void {
	const { rng } = p;
	const w = Math.min(1.7, wide * 0.55);
	const top = h * 0.84;
	const high = h * 0.52;
	const cloth = pick(rng, [0x7c3438, 0x3f5a48, 0x4d4668]);
	on(p, f, beam(rng, w + 0.4, 0.07, 0.07, 0.006), { color: PALETTE.timberDark, at: [t, top, 0.13] });
	const hem: [number, number][] = [];
	for (let i = 0; i <= 8; i++) hem.push([-w / 2 + (i * w) / 8, -high + (i % 2 ? 0.16 : 0) + jig(rng, 0.05)]);
	on(p, f, cutout([...hem, [w / 2, 0], [-w / 2, 0]], 0.03), { color: cloth, top: cloth, tint: 0.05, at: [t, top, 0.1] });
	for (const s of [-1, 1]) on(p, f, batten(rng, 0.07, high * 0.86, 0.01, 0.003), { color: 0xa8894a, at: [t + s * (w / 2 - 0.13), top - high * 0.45, 0.118] });
	// A plain lozenge, so it is nobody's crest.
	on(p, f, cutout([[0, 0.36], [0.26, 0], [0, -0.36], [-0.26, 0]], 0.02), { color: 0xb8975a, at: [t, top - high * 0.42, 0.125] });
}

import { BoxGeometry, CylinderGeometry, type Group, type Mesh, SphereGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { lumpy, Parts } from '../parts';
import { raiseHouse } from './house';
import { courses } from './masonry';
import { gableRoof } from './roof';
import { batten, beam, cutout, type Face, flush, jig, on, pick, sleeve, Soup, type V3, wrap, type Pane } from './shapes';

/** The family's neighbours: an inn under slate, a thatched cottage, a smithy with a lean-to. */
export type Neighbour = 'inn' | 'cottage' | 'smithy';

const SLATE = [0x5c6876, 0x66727e, 0x525d6b, 0x707a82];
/** Warmer, since the dormers' far sides are in blue shade. */
const DORMER_SLATE = [0x75706a, 0x6c6862, 0x7e7972];
const SHINGLE = [0x7a6a56, 0x6c5d4b, 0x887660, 0x75705a];

/** A neighbour's house, filling its block like `house` and told apart by its roof. */
export function neighbour({ kind, ...f }: Footprint & { kind: Neighbour }): Group {
	const p = new Parts(f.seed ?? 1);
	const panes: Pane[] = [];
	const apart = { inn, cottage, smithy }[kind](p, f, panes);
	const g = wrap(`kit:${kind}`, p);
	g.userData.panes = panes;
	if (apart) {
		apart.userData.cutawayWithParent = true;
		g.children[0]!.add(apart);
	}
	return g;
}

interface Slope {
	/** Eave height, ridge over eave, and half the roof's span. */
	eave: number;
	rise: number;
	half: number;
}

/** A gabled window standing out of the roof's front slope at `x`, its face at `z`. */
function dormer(p: Parts, { eave, rise, half }: Slope, x: number, z: number, colours: readonly number[]): Pane {
	const { rng } = p;
	const at = (y: number) => half * (1 - (y - eave) / rise);
	const base = eave + rise * (1 - z / half) - 0.12;
	const wall = base + 0.82;
	const peak = wall + 0.62;
	const w = 0.6;
	const body = new Soup().quad([x - w, base, z], [x + w, base, z], [x + w, wall, z], [x - w, wall, z]).tri([x - w, wall, z], [x + w, wall, z], [x, peak - 0.06, z]);
	body.tri([x + w, base, z], [x + w, wall, at(wall)], [x + w, wall, z]).tri([x - w, base, z], [x - w, wall, z], [x - w, wall, at(wall)]);
	p.add(body.geometry(), { color: PALETTE.plasterShade, top: PALETTE.plaster, tint: 0.03 });
	// Three laps of tiles each side, running back into the big roof.
	const run = w + 0.2;
	const slope = (peak - wall) / w;
	for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
		const o = [1, 0.66, 0.33, 0].map((k) => k * run);
		const y = (off: number, lift: number) => peak - off * slope + lift;
		const [lo, hi] = [o[i]! + 0.03, o[i + 1]!];
		const [yl, yh] = [y(lo, 0.09), y(hi, 0.03)];
		const f = z + 0.2 - i * 0.012;
		const q: V3[] = [[x + s * lo, yl, f], [x + s * lo, yl, at(yl) - 0.1], [x + s * hi, yh, at(yh) - 0.1], [x + s * hi, yh, f]];
		const g = new Soup();
		const edge: V3[] = [[x + s * lo, yl - 0.07, f], [x + s * hi, yh - 0.07, f]];
		if (s > 0) g.quad(q[0]!, q[1]!, q[2]!, q[3]!).quad(edge[0]!, q[0]!, q[3]!, edge[1]!);
		else g.quad(q[3]!, q[2]!, q[1]!, q[0]!).quad(edge[1]!, q[3]!, q[0]!, edge[0]!);
		p.add(g.geometry(), { color: pick(rng, colours), tint: 0.09 });
	}
	const f: Face = { yaw: 0, out: z };
	const wy = base + 0.5;
	on(p, f, new BoxGeometry(0.56, 0.5, 0.04), { color: 0x4a3a20, top: 0xf0b850, tint: 0.02, at: [x, wy, 0.012] });
	on(p, f, batten(rng, 0.035, 0.5, 0.02, 0.002), { color: 0x3a2618, at: [x, wy, 0.035] });
	for (const s of [-1, 1]) {
		on(p, f, batten(rng, 0.09, 0.66, 0.08, 0.006), { color: PALETTE.timber, at: [x + s * 0.32, wy, 0] });
		on(p, f, batten(rng, 0.1, Math.hypot(run, run * slope), 0.07, 0.006), { color: PALETTE.timberDark, top: PALETTE.timber, at: [x + (s * run) / 2, peak - (run * slope) / 2 - 0.08, 0.13], rz: s * Math.atan2(run, run * slope) });
	}
	on(p, f, batten(rng, 0.84, 0.09, 0.13, 0.008), { color: PALETTE.timber, top: 0x9a6a3e, at: [x, wy - 0.31, 0] });
	return { x, y: wy, z: z + 0.036, w: 0.56, h: 0.5 };
}

/** Steep slate, two lit dormers, a stone ground floor and a mug on a hanging sign. */
function inn(p: Parts, f: Footprint, panes: Pane[]): void {
	const pitch = 0.5;
	const { doorAt, panes: low } = raiseHouse(p, f, { style: 'tile', tiles: SLATE, ridge: 0x8c98a4, deck: 0x2a2e34, mossy: 0.03, tile: [0.72, 0.66], pitch, plaster: 0xf0dcb4, shutter: 0x4a6f8c, stone: true, chimney: [-f.w * 0.36, -0.5, 1.25] });
	const { rng } = p;
	const half = f.d / 2 + 0.35;
	const slope = { eave: f.h - 0.1, rise: half * 2 * pitch, half };
	panes.push(...low);
	for (const s of [-1, 1]) panes.push(dormer(p, slope, s * f.w * 0.2 + 0.25, half * 0.64, DORMER_SLATE));
	const front: Face = { yaw: 0, out: f.d / 2 };
	const x = doorAt + 1.12;
	const y = f.h - 0.72;
	on(p, front, beam(rng, 0.08, 0.08, 0.5, 0.006), { color: PALETTE.iron, at: [x, y + 0.42, 0.26] });
	for (const s of [-1, 1]) on(p, front, beam(rng, 0.025, 0.2, 0.025, 0.002), { color: PALETTE.iron, at: [x + s * 0.22, y + 0.33, 0.46] });
	on(p, front, cutout([[-0.36, -0.27], [0, -0.35], [0.36, -0.27], [0.36, 0.25], [-0.36, 0.25]], 0.06), { color: 0x2f4a5c, top: 0x3d6076, tint: 0.03, at: [x, y, 0.46] });
	// The mug: its body, froth and handle.
	on(p, front, batten(rng, 0.25, 0.27, 0.03, 0.004), { color: 0xc8923a, top: 0xe8b850, at: [x - 0.04, y - 0.06, 0.49] });
	on(p, front, batten(rng, 0.3, 0.1, 0.045, 0.01), { color: 0xf4ecd8, at: [x - 0.04, y + 0.12, 0.49] });
	on(p, front, new TorusGeometry(0.075, 0.022, 4, 8), { color: 0xe8b850, at: [x + 0.13, y - 0.06, 0.505] });
}

/** Low thatch, and a stork that nests on the wide chimney at its end. Returns the nest, a mesh of its own: it stands up into the heir's yard, and fades without the house (#631). */
function cottage(house: Parts, f: Footprint, panes: Pane[]): Mesh {
	const x = f.w * 0.28;
	const z = -f.d * 0.1;
	const pitch = 0.45;
	const { panes: low } = raiseHouse(house, f, { style: 'thatch', pitch, shutter: 0x9a4f3c, chimney: [x, z, 1.25], pots: false });
	panes.push(...low);
	const p = new Parts((f.seed ?? 1) + 1);
	const { rng } = p;
	const top = f.h - 0.1 + (f.d + 0.9) * pitch + 0.66;
	p.add(lumpy(new CylinderGeometry(0.62, 0.42, 0.26, 9), 0.12, 5), { color: 0x4a3826, top: 0x8a7048, at: [x, top + 0.12, z] });
	for (let i = 0; i < 16; i++) {
		const a = i * 2.4;
		p.add(beam(rng, 0.62, 0.035, 0.035, 0.008), { color: pick(rng, [0x6a5236, 0x8a7048, 0x55402a]), at: [x + Math.cos(a) * 0.42, top + 0.12 + rng.next() * 0.15, z + Math.sin(a) * 0.42], rot: [0, -a + 1.3 + jig(rng, 0.3), jig(rng, 0.25)] });
	}
	const y = top + 0.24;
	const legs = { color: 0xc8503a, tint: 0.04 };
	for (const s of [-1, 1]) p.add(beam(rng, 0.035, 0.42, 0.035, 0.004), { ...legs, at: [x + s * 0.06, y + 0.2, z] });
	p.add(lumpy(new SphereGeometry(0.2, 7, 5), 0.05, 4), { color: 0xd8d4c8, top: 0xf8f4ea, at: [x, y + 0.52, z], scale: [1.35, 0.85, 0.85], rot: [0, 0, 0.25] });
	p.add(beam(rng, 0.34, 0.1, 0.24, 0.02), { color: 0x24222a, at: [x + 0.24, y + 0.47, z], rot: [0, 0, -0.25] });
	p.add(beam(rng, 0.075, 0.38, 0.075, 0.008), { color: 0xf4f0e6, at: [x - 0.24, y + 0.76, z], rot: [0, 0, 0.25] });
	p.add(lumpy(new SphereGeometry(0.095, 6, 5), 0.04, 6), { color: 0xf8f4ea, at: [x - 0.3, y + 0.97, z] });
	p.add(new CylinderGeometry(0.004, 0.035, 0.36, 4), { ...legs, at: [x - 0.5, y + 0.92, z], rot: [0, 0, 1.72] });
	return p.build('kit:stork');
}

/** A tiled house with a low plank workshop against it, under silver shingles, at its west end: the camera never
 * looks at it from further west, so the tall roof doesn't lean over whoever is behind the low one. */
function smithy(p: Parts, f: Footprint, panes: Pane[]): void {
	const { rng } = p;
	const wing = f.w * 0.38;
	const main = f.w - wing;
	p.origin = [wing / 2, 0, 0];
	const { panes: low } = raiseHouse(p, { ...f, w: main }, { style: 'tile', tiles: [0xa8462e, 0x8f3a26, 0xb5563a], pitch: 0.5, shutter: 0x4f7a58, chimney: [f.w * 0.28 - wing / 2, -f.d * 0.1, 1.3], joined: true });
	panes.push(...low.map((o) => ({ ...o, x: o.x + wing / 2 })));
	p.origin = [-main / 2, 0, 0];
	const h = f.h * 0.68;
	const foot = 0.4;
	const front: Face = { yaw: 0, out: f.d / 2 - 0.12 };
	const side: Face = { yaw: -Math.PI / 2, out: wing / 2 - 0.04 };
	const deep = f.d - 0.24;
	p.add(sleeve(wing - 0.08, h, deep), { color: 0x3a281a, top: 0x5c4230, at: [0, h / 2, 0], solidOnly: true });
	courses(p, front, { t0: 0.04 - wing / 2, t1: wing / 2, y0: 0, y1: foot, course: 0.4, stone: 0.8 });
	courses(p, side, { t0: -deep / 2, t1: deep / 2, y0: 0, y1: foot, course: 0.4, stone: 0.8 });
	const boards = Math.round(wing / 0.36);
	for (let i = 0; i < boards; i++) on(p, front, batten(rng, wing / boards - 0.02, h - foot, 0.04, 0.008), { color: pick(rng, [0x75593e, 0x674c34, 0x846848]), top: 0x927656, tint: 0.1, at: [-wing / 2 + ((i + 0.5) * wing) / boards, foot + (h - foot) / 2, 0] });
	const span = f.d + 0.5;
	// Steep enough that the far slope is turned from the camera: a second layer over the heir.
	const rise = span * 0.44;
	gableRoof(p, { len: wing + 0.35, span, eave: h - 0.08, rise, sag: 0.16, colours: SHINGLE, ridge: 0x9a8a72, deck: 0x35291e, tilesOnlyFaded: true, tile: [0.62, 0.7], mossy: 0.22 })();
	const gable = new Soup().tri([-deep / 2, h, 0], [deep / 2, h, 0], [0, h + rise - 0.25, 0]).geometry();
	on(p, side, gable, { color: 0x674c34, top: 0x846848, at: [0, 0, 0], solidOnly: true });
	// The end wall faces the road: planks up into the gable, a tie beam, and a horseshoe over it for luck.
	const planks = Math.round(deep / 0.42);
	const wide = deep / planks;
	for (let i = 0; i < planks; i++) {
		const t = -deep / 2 + (i + 0.5) * wide;
		const top = h + (rise - 0.3) * (1 - (Math.abs(t) + wide / 2) / (deep / 2));
		on(p, side, flush(rng, wide - 0.03, top - foot, 0.03), { color: pick(rng, [0x75593e, 0x674c34, 0x846848]), top: 0xa08462, tint: 0.1, at: [t, (foot + top) / 2, 0] });
	}
	on(p, side, batten(rng, deep, 0.16, 0.07), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h - 0.12, 0.03] });
	on(p, side, new TorusGeometry(0.2, 0.05, 4, 9, Math.PI * 1.35), { color: 0x6a6668, top: 0x9a969a, at: [0, h + 0.38, 0.06], rz: Math.PI * 0.825 });
	// The forge: its glow behind a wide hatch, propped open.
	on(p, front, new BoxGeometry(1.5, 0.72, 0.05), { color: 0xb8401c, top: 0xffa03c, tint: 0.05, at: [0.1, foot + 0.72, 0.045] });
	for (const s of [-1, 1]) on(p, front, batten(rng, 0.12, 0.9, 0.12), { color: PALETTE.timberDark, at: [0.1 + s * 0.8, foot + 0.72, 0.02] });
	on(p, front, batten(rng, 1.9, 0.13, 0.22), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0.1, foot + 0.3, 0.02] });
	p.origin = [0, 0, 0];
}

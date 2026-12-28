import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, type Mesh, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { board, convex, hoop, outOfTrue, prism, quilted, shade, stud, turned } from './joinery';
import type { Footprint, Habitat } from './nature';
import { lumpy, Parts, PROUD } from './parts';
import { addBarrelLoad, addCrateLoad, addPot, aged, clayFor, MORE_BARRELS, MORE_CRATES, MORE_POTS, overgrow } from './vessels';

/** Things the heir breaks, opens, banks at or walks past: joined from boards, straps and turned clay. */

type V3 = [number, number, number];

const wrap = (name: string, parts: Parts): Group => {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	return g;
};

const HALF = Math.PI / 2;
/** Turns a front-facing board to face up, right, left or back. */
const UP: V3 = [-HALF, 0, 0];
const RIGHT: V3 = [0, HALF, 0];
const LEFT: V3 = [0, -HALF, 0];
const BACK: V3 = [0, Math.PI, 0];

const STRAW = PALETTE.straw;
const HOLE = 0x1c120c;
const BRASS = 0xe0b040;
const IRON = 0x544e4a;

/** Loose straw poking out of something, each stalk a sliver. */
function straw(p: Parts, n: number, at: V3, spread: number, length = 0.18): void {
	for (let i = 0; i < n; i++) {
		const [x, z] = [(p.rng.next() - 0.5) * spread, (p.rng.next() - 0.5) * spread];
		p.add(new CylinderGeometry(0, 0.008, length, 3, 1, true), { color: shade(STRAW, 0.7), top: STRAW, at: [at[0] + x, at[1] + length * 0.3, at[2] + z], rot: [(p.rng.next() - 0.5) * 2.2, p.rng.next() * 6, (p.rng.next() - 0.5) * 2.2] });
	}
}

/** Kinds of pot, crate and barrel, the plain three of each first. The seed picks one. */
export const POT_KINDS = 3 + MORE_POTS.length;
export const CRATE_KINDS = 3 + MORE_CRATES.length;
export const BARREL_KINDS = 3 + MORE_BARRELS.length;

/**
 * A clay pot: a jug with two ears, a jar with cloth tied over it, a crock with a lid, or one of
 * `MORE_POTS`. Every kind wears a painted band, which is how a pot says it can be broken.
 */
export function pot({ seed = 1, region = 'village', wild = 0 }: { seed?: number } & Habitat = {}): Group {
	const p = new Parts(seed);
	const kind = seed % POT_KINDS;
	overgrow(p, 0.27, wild);
	const other = MORE_POTS[kind - 3];
	if (other) {
		addPot(p, other, seed, { region, wild });
		return wrap('kit:pot', p);
	}
	const SEG = 12;
	const paint = [0x3d5f8a, 0xf0e4c8, 0x4c7a2c][kind] ?? 0xf0e4c8;
	const clay = clayFor(seed, { region, wild });
	const wob = 0.018;
	const throwPot = (pts: [number, number][], color: number, top = color, tint = 0.05) => p.add(turned(pts, SEG, wob, seed), { color, top, tint });
	// Foot, belly and shoulder, with a throwing ridge under the neck.
	throwPot([[0.17, 0], [0.2, 0.012], [0.2, 0.045], [0.175, 0.06]], shade(clay, 0.6));
	throwPot([[0.175, 0.055], [0.26, 0.14], [0.315, 0.25]], shade(clay, 0.62), shade(clay, 0.85));
	throwPot([[0.322, 0.245], [0.334, 0.26], [0.334, 0.38], [0.322, 0.395]], paint, paint, 0.03);
	throwPot([[0.315, 0.39], [0.285, 0.49], [0.215, 0.585]], shade(clay, 0.9), shade(clay, 1.1));
	throwPot([[0.215, 0.58], [0.228, 0.592], [0.222, 0.612], [0.17, 0.622]], shade(clay, 1.2));
	// A painted zigzag round the band.
	const mark = kind === 1 ? PALETTE.terracotta : 0xf0e4c8;
	for (let i = 0; i < SEG; i++) {
		// On the facet as thrown, out of true and all, just proud of the paint.
		const corner = (n: number) => {
			const a = (n / SEG) * Math.PI * 2;
			const r = (0.334 + 0.005) * outOfTrue(a, wob, seed);
			return [Math.sin(a) * r, Math.cos(a) * r] as const;
		};
		const [[x0, z0], [x1, z1]] = [corner(i), corner(i + 1)];
		const on = (t: number, y: number): V3 => [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t];
		const up = i % 2 ? 1 : -1;
		p.add(convex([[on(0.1, 0.32 - 0.042 * up), on(0.9, 0.32 - 0.042 * up), on(0.5, 0.32 + 0.042 * up)], [[0, 0.32, 0]]]), { color: mark, tint: 0.02 });
	}
	if (kind === 1) {
		// Cloth tied down over the mouth, its hem flaring below the string.
		const cloth = PALETTE.cloth;
		throwPot([[0.17, 0.62], [0.165, 0.68]], shade(clay, 0.9));
		const hem = turned([[0.265, 0.6], [0.185, 0.675]], 14);
		const pos = hem.getAttribute('position');
		for (let i = 0; i < pos.count; i += 2) if ((i / 2) % 2) pos.setXYZ(i, pos.getX(i) * 0.84, 0.63, pos.getZ(i) * 0.84);
		p.add(hem, { color: shade(cloth, 0.75), top: cloth });
		p.add(turned([[0.19, 0.69], [0.185, 0.725], [0.11, 0.765], [0.001, 0.775]], SEG), { color: shade(cloth, 0.85), top: cloth });
		p.add(new TorusGeometry(0.187, 0.014, 4, SEG), { color: PALETTE.terracotta, at: [0, 0.682, 0], rot: [HALF, 0, 0] });
		for (const s of [-1, 1]) p.add(tapered([[0, 0, 0], [s * 0.04, -0.03, 0.03], [s * 0.06, -0.1, 0.045]], 0.011, 0.007, 3, 4), { color: PALETTE.terracotta, at: [0, 0.68, 0.19] });
		return wrap('kit:pot', p);
	}
	// Neck and rolled lip, then down into the dark.
	throwPot([[0.17, 0.615], [0.155, 0.67]], shade(clay, 0.9));
	throwPot([[0.155, 0.665], [0.21, 0.7], [0.215, 0.73], [0.19, 0.748], [0.15, 0.74]], shade(clay, 1.05), shade(clay, 1.25));
	throwPot([[0.15, 0.741], [0.135, 0.68], [0.001, 0.6]], HOLE, shade(clay, 0.6));
	for (const s of [-1, 1]) p.add(tapered([[s * 0.17, 0.69, 0], [s * 0.3, 0.7, 0], [s * 0.335, 0.6, 0], [s * 0.27, 0.49, 0]], 0.024, 0.03, 5, 5), { color: shade(clay, 0.85), top: shade(clay, 1.1) });
	if (kind === 2) {
		// A lid with a knob, set a little askew.
		p.add(turned([[0.21, 0], [0.215, 0.02], [0.13, 0.055], [0.045, 0.065], [0.035, 0.085], [0.055, 0.105], [0.035, 0.13], [0.001, 0.135]], SEG), { color: shade(clay, 0.85), top: shade(paint, 1.1), at: [0.012, 0.745, 0.01], rot: [0.05, 0, -0.06] });
	}
	return wrap('kit:pot', p);
}

/**
 * A slatted crate, nailed and braced: plain, with a slat stove in and straw showing, roped, or with
 * one of the `MORE_CRATES` loads. `userData.open` marks one with no lid to crack.
 */
export function crate({ seed = 1, region = 'village', wild = 0 }: { seed?: number } & Habitat = {}): Group {
	const p = new Parts(seed);
	const s = 0.85;
	const f = 0.1;
	const kind = seed % CRATE_KINDS;
	const load = MORE_CRATES[kind - 3];
	const slat = aged(0x9a6c3c, wild);
	const rail = aged(0xb8864e, wild);
	overgrow(p, 0.42, wild);
	const inner = s - 0.09;
	p.add(new BoxGeometry(inner, inner, inner), { color: 0x2e1d10, at: [0, s / 2, 0] });
	const FACES: V3[] = [[0, 0, 0], RIGHT, BACK, LEFT];
	const out = (rot: V3, x: number, y: number, z: number): V3 => [x * Math.cos(rot[1]) + z * Math.sin(rot[1]), y, -x * Math.sin(rot[1]) + z * Math.cos(rot[1])];
	const span = s - 2 * f;
	for (const [i, rot] of FACES.entries()) {
		for (let j = 0; j < 4; j++) {
			// The stove-in slat hangs by one nail.
			const broken = kind === 1 && i === 0 && j === 2;
			const h = span / 4 - 0.012;
			const y = f + (j + 0.5) * (span / 4);
			board(p, broken ? span * 0.55 : span + 0.02, h, 0.05, { color: slat, sides: broken ? 'open' : 'face', at: out(rot, broken ? -span * 0.2 : 0, y, s / 2 - 0.055 + p.rng.next() * 0.008), rot: [0, rot[1], broken ? -0.09 : 0], vary: 0.18 });
		}
		// Rails top and bottom, and a brace between them, nailed at each end.
		for (const y of [f / 2, s - f / 2]) board(p, s - 2 * f + 0.02, f, 0.06, { color: rail, sides: 'open', at: out(rot, 0, y, s / 2 - 0.035), rot });
		const long = Math.hypot(span, span) - 0.05;
		board(p, f * 0.85, long, 0.03, { color: aged(0xc89a5e, wild), sides: 'open', at: out(rot, 0, s / 2, s / 2 - 0.012), rot: [0, rot[1], i % 2 ? HALF / 2 : -HALF / 2] });
		const lean = i % 2 ? 1 : -1;
		for (const e of [-1, 1]) p.add(stud(), { color: IRON, at: out(rot, -lean * e * span * 0.4, s / 2 + e * span * 0.4, s / 2 + 0.003), rot });
	}
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			// Corner posts, worn on the two faces that show, proud of the rails they hold.
			const at: V3 = [(sx * (s - f)) / 2, s / 2 + PROUD / 2, (sz * (s - f)) / 2];
			const w = f + 2 * PROUD;
			const c = 0.02;
			const o = w / 2;
			p.add(prism([[-o, -o], [o, -o], [o, o - c], [o - c, o], [-o, o]], s + PROUD), { color: aged(0xa87a44, wild), at, rot: [0, sx > 0 ? (sz > 0 ? 0 : HALF) : sz > 0 ? -HALF : Math.PI, HALF], tint: 0.06 });
			for (const y of [f / 2, s - f / 2]) p.add(stud(), { color: IRON, at: [at[0], y, sz * (s / 2 + PROUD)], rot: sz > 0 ? [0, 0, 0] : BACK });
		}
	}
	if (load) addCrateLoad(p, load, load === 'heap' ? s : s + 0.02, seed, { region, wild });
	if (load !== 'heap') {
		// The top: boards across, held by a batten.
		const boards = 5;
		for (let j = 0; j < boards; j++) {
			const d = (s - 0.05) / boards;
			board(p, s - 0.2, d - 0.012, 0.05, { color: slat, sides: 'open', at: [0, s - 0.036 + p.rng.next() * 0.006, -s / 2 + 0.025 + (j + 0.5) * d], rot: [-HALF, 0, (p.rng.next() - 0.5) * 0.03], vary: 0.18 });
		}
		for (const x of [-0.24, 0.24]) {
			board(p, 0.09, s - 0.22, 0.025, { color: rail, sides: 'open', at: [x, s + 0.011, 0], rot: UP });
			for (const z of [-0.28, 0, 0.28]) p.add(stud(), { color: IRON, at: [x, s + 0.022, z], rot: UP });
		}
	}
	if (kind === 1) straw(p, 9, [0.16, s * 0.56, s / 2 - 0.13], 0.2, 0.16);
	if (kind === 2) {
		// A rope round it, knotted on top.
		const r = s / 2 + 0.018;
		const rope = 0xd0b078;
		for (const [w, h, at] of [
			[0.035, s, [0, s / 2, r]],
			[0.035, s, [0, s / 2, -r]],
			[0.035, 0.03, [0, s + 0.03, r - 0.01]],
		] as [number, number, V3][]) p.add(new CylinderGeometry(w / 2, w / 2, h, 5, 1, true), { color: rope, at });
		p.add(new CylinderGeometry(0.018, 0.018, 2 * r, 5, 1), { color: rope, at: [0, s + 0.035, 0], rot: [HALF, 0, 0] });
		p.add(lumpy(new IcosahedronGeometry(0.05, 0), 0.2, seed), { color: rope, at: [0, s + 0.05, 0.05] });
		for (const x of [-1, 1]) p.add(tapered([[0, 0, 0], [x * 0.08, 0.03, 0.04], [x * 0.13, -0.012, 0.09]], 0.016, 0.012, 3, 4), { color: rope, at: [0, s + 0.05, 0.05] });
	}
	const g = wrap('kit:crate', p);
	g.userData.open = load === 'heap';
	return g;
}

/** Radius of a barrel's staves at `y`. */
const bulge = (y: number) => 0.385 - 0.085 * Math.pow(Math.abs(y - 0.475) / 0.475, 1.8);

/** How much smaller a barrel on its side is, to lie within a standing one's collider. */
const LYING = 0.88;

/**
 * A coopered barrel: a groove between staves, riveted hoops and a head sunk below the staves' ends.
 * Plain, patched, with a tap, or one of `MORE_BARRELS`.
 */
export function barrel({ seed = 1, region = 'village', wild = 0 }: { seed?: number } & Habitat = {}): Group {
	const p = new Parts(seed);
	const kind = seed % BARREL_KINDS;
	const load = MORE_BARRELS[kind - 3];
	const lying = load === 'lying';
	const STAVES = 12;
	const rows = [0, 0.2, 0.475, 0.75, 0.95];
	const step = (Math.PI * 2) / STAVES;
	const at = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
	for (let i = 0; i < STAVES; i++) {
		const [a0, a1] = [i * step, (i + 1) * step];
		const [b0, b1] = [a0 + 0.05, a1 - 0.05];
		const faces: V3[][] = [];
		for (let j = 0; j + 1 < rows.length; j++) {
			const [y0, y1] = [rows[j]!, rows[j + 1]!];
			const [r0, r1] = [bulge(y0), bulge(y1)];
			const g = 0.02;
			faces.push([at(b0, r0, y0), at(b1, r0, y0), at(b1, r1, y1), at(b0, r1, y1)]);
			faces.push([at(a0, r0 - g, y0), at(b0, r0, y0), at(b0, r1, y1), at(a0, r1 - g, y1)]);
			faces.push([at(b1, r0, y0), at(a1, r0 - g, y0), at(a1, r1 - g, y1), at(b1, r1, y1)]);
		}
		// The stave's end, and its inner face above the head.
		const r = bulge(0.95);
		faces.push([at(a0, r - 0.02, 0.95), at(b0, r, 0.95), at(b1, r, 0.95), at(a1, r - 0.02, 0.95)]);
		const k = 1 + (p.rng.next() - 0.5) * 0.3;
		p.add(convex(faces), { color: shade(aged(0x70462a, wild), k), top: shade(aged(0x9c6436, wild), k), tint: 0.03 });
	}
	p.add(turned([[0.29, 0.952], [0.255, 0.95], [0.25, 0.9]], STAVES), { color: 0x4a2e1a, top: 0xb07c48 });
	p.add(new CylinderGeometry(0.255, 0.255, 0.02, STAVES), { color: 0x2e1d10, at: [0, 0.892, 0] });
	// The head's boards, cut to the round.
	for (const [i, z] of [-0.165, 0, 0.165].entries()) {
		const x = (e: number) => Math.sqrt(Math.max(0, 0.245 ** 2 - e ** 2));
		const [z0, z1] = [z - 0.078, z + 0.078];
		p.add(convex([[[-x(z0), 0, z0], [x(z0), 0, z0], [x(z1), 0, z1], [-x(z1), 0, z1]], [[0, -1, 0]]]), { color: shade(0xa87444, 1 + (i - 1) * 0.1), at: [0, 0.91, 0] });
	}
	p.add(new CylinderGeometry(0.035, 0.04, 0.04, 6), { color: 0xd0a870, at: [0.07, 0.925, 0.06] });
	for (const [y, h] of [[0.09, 0.06], [0.27, 0.05], [0.68, 0.05], [0.86, 0.06]] as const) {
		const r = bulge(y) + 0.003;
		p.add(hoop(r, y, h, 0.015, STAVES), { color: IRON, tint: 0.08 });
		const a = step / 2 + step * (seed % 3);
		p.add(stud(0.02), { color: shade(IRON, 1.5), at: at(a, (r + 0.012) * Math.cos(step / 2), y), rot: [0, a, 0] });
	}
	if (kind === 1) {
		// A split stave patched with new wood.
		const a = -step * 1.5;
		const rot: V3 = [0, a, 0];
		board(p, 0.13, 0.27, 0.02, { color: 0xb8864e, at: at(a, 0.378, 0.475), rot });
		for (const y of [0.375, 0.575]) p.add(stud(0.014), { color: IRON, at: at(a, 0.388, y), rot });
	}
	if (kind === 0 || lying) {
		// A tap to draw from.
		p.add(new CylinderGeometry(0.024, 0.03, 0.12, 6), { color: 0xc8965a, at: [0, 0.18, 0.375], rot: [HALF, 0, 0] });
		p.add(new CylinderGeometry(0.016, 0.02, 0.07, 5), { color: 0xc8965a, at: [0, 0.155, 0.415] });
		p.add(new BoxGeometry(0.07, 0.022, 0.022), { color: 0x7a4a2a, at: [0, 0.225, 0.405] });
	}
	if (lying) {
		const g = wrap('kit:barrel', p);
		// On its side, its head to the camera, over the chocks.
		const body = g.children[0]!;
		body.rotation.x = HALF;
		body.scale.setScalar(LYING);
		body.position.set(0, bulge(0.475) * LYING + 0.05, -0.475 * LYING);
		const ground = new Parts(seed);
		addBarrelLoad(ground, load, 0, 0, seed, { region, wild });
		overgrow(ground, 0.34, wild);
		g.add(ground.build('kit:barrel:chocks'));
		return g;
	}
	if (load) addBarrelLoad(p, load, 0.95, 0.26, seed, { region, wild });
	overgrow(p, 0.36, wild);
	return wrap('kit:barrel', p);
}

/** The cloth a plain chest is lined with. */
const LINEN = { color: 0xffb878, tint: 0.05 };
/** An open lid has its back to the sun, and in the shade no paint shows there: a faint warmth of its own does (#708). */
const LINEN_GLOW = 0.35;
let linenMaterial: MeshStandardMaterial | null = null;

export interface ChestPiece {
	group: Group;
	/** The lid on its hinge at the chest's back top edge. */
	lid: Group;
	/** Lift the lid: 0 is shut, 1 is open. The lid's lining is drawn only while it shows. */
	open(share: number): void;
}

/** A point on a chest lid's curve, `a` from its front edge (0) over to its hinge (pi). */
type Arch = (a: number, out?: number) => [number, number];

/** A strap bent over an arched lid, `w` wide about x = 0. */
function archStrap(arch: Arch, w: number, thick: number, segments: number, inner = -0.004): ReturnType<typeof convex>[] {
	return Array.from({ length: segments }, (_, i) => {
		// Its ends reach a little below the wood's, not onto their plane.
		const a0 = i ? (i / segments) * Math.PI : -0.015;
		const a1 = i + 1 < segments ? ((i + 1) / segments) * Math.PI : Math.PI + 0.015;
		return prism([arch(a0, inner), arch(a0, thick), arch(a1, thick), arch(a1, inner)], w);
	});
}

/**
 * A chest `w` wide, planked and iron-bound, with a curved lid of staves on a hinge. The family's is
 * the richer: crimson boards bound in gold, a crest on the lock, gold feet and a quilted lining.
 */
export function chest({ family = false, seed = 1 }: { family?: boolean; seed?: number } = {}): ChestPiece {
	const w = family ? 1.3 : 1;
	const d = family ? 0.85 : 0.7;
	const h = family ? 0.6 : 0.5;
	const wood = family ? 0x9c2424 : PALETTE.timber;
	const lidWood = family ? 0xb42e2e : 0x8a5830;
	const band = family ? PALETTE.familyGold : IRON;
	const bandEdge = family ? 0xffd870 : 0x8c857c;
	const rivet = family ? 0xffe08a : 0xa09a90;
	const wall = 0.05;
	const foot = 0.05;
	const straps = [-0.35 * w, 0.35 * w];
	const body = new Parts(seed);

	// Walls of three boards each, front and back lapping the sides.
	const rows = 3;
	const rowH = (h - foot) / rows;
	const plank = { color: family ? 0x861c1c : 0x6c4226, top: wood, worn: 0.014, vary: 0.14 };
	for (let i = 0; i < rows; i++) {
		const y = foot + (i + 0.5) * rowH;
		const jog = () => p01(body) * 0.006;
		board(body, w, rowH, wall, { ...plank, at: [0, y, d / 2 - wall / 2 - jog()] });
		board(body, w, rowH, wall, { ...plank, at: [0, y, -d / 2 + wall / 2 + jog()], rot: BACK });
		for (const s of [-1, 1]) board(body, d - 2 * wall - 0.014, rowH, wall, { ...plank, at: [s * (w / 2 - wall / 2 - jog()), y, 0], rot: s > 0 ? RIGHT : LEFT });
	}
	// Inside: a boarded floor, then what lines it.
	const [iw, id] = [w - 2 * wall, d - 2 * wall];
	for (let i = 0; i < 3; i++) board(body, iw, id / 3, 0.03, { color: 0x5a3820, sides: 'face', at: [0, foot + 0.06, (i - 1) * (id / 3)], rot: UP });
	if (family) {
		const velvet = { color: 0x6a1420, top: 0xc03a3a, tint: 0.05 };
		body.add(quilted(iw - 0.02, id - 0.02, 6, 4, 0.035), { ...velvet, color: 0xb03434, at: [0, foot + 0.12, 0], rot: UP });
		body.add(quilted(iw - 0.02, h - foot - 0.18, 6, 2, 0.022), { ...velvet, at: [0, foot + 0.08 + (h - foot) / 2, -id / 2 + 0.004] });
		for (const s of [-1, 1]) body.add(quilted(id - 0.02, h - foot - 0.18, 4, 2, 0.022), { ...velvet, at: [s * (iw / 2 - 0.004), foot + 0.08 + (h - foot) / 2, 0], rot: s > 0 ? LEFT : RIGHT });
		// Gold cord along the lining's top, and the family's letters, rolled and ribboned.
		for (const z of [-1, 1]) body.add(new CylinderGeometry(0.014, 0.014, iw, 5, 1, true), { color: BRASS, at: [0, h - 0.07, z * (id / 2 - 0.012)], rot: [0, 0, HALF] });
		for (const [x, z, r] of [[-0.24, 0.02, 0.35], [-0.14, 0.1, 0.1], [0.28, -0.04, -0.5]] as V3[]) {
			body.add(new CylinderGeometry(0.036, 0.036, 0.34, 7), { color: 0xe8d8b0, at: [x, foot + 0.19, z], rot: [0, r, HALF] });
			body.add(new CylinderGeometry(0.042, 0.042, 0.04, 7, 1, true), { color: PALETTE.familyGold, at: [x, foot + 0.19, z], rot: [0, r, HALF] });
		}
	} else {
		// Lined with the lid's sackcloth, deeper: in the shade a paler one turns green.
		body.add(quilted(iw - 0.02, h - foot - 0.14, 3, 1, 0.012), { color: 0xe08a48, at: [0, foot + 0.06 + (h - foot) / 2, -id / 2 + 0.004] });
		for (const s of [-1, 1]) body.add(quilted(id - 0.02, h - foot - 0.14, 2, 1, 0.012), { color: 0xe08a48, at: [s * (iw / 2 - 0.004), foot + 0.06 + (h - foot) / 2, 0], rot: s > 0 ? LEFT : RIGHT });
		// Sacking and straw where the loot lay.
		body.add(lumpy(new SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, HALF), 0.22, seed), { color: 0x8a6c44, top: 0xc4a470, at: [-0.08, foot + 0.07, 0], scale: [iw * 0.36, 0.1, id * 0.42] });
		straw(body, 12, [0.1, foot + 0.1, 0], 0.42, 0.17);
	}

	// Upright straps front and back, riveted, running under the rim and into the feet.
	for (const x of straps) {
		for (const z of [-1, 1]) {
			const rot = z > 0 ? ([0, 0, 0] as V3) : BACK;
			board(body, 0.1, h - 0.03, 0.03, { color: band, edge: bandEdge, vary: 0.05, at: [x, (h - 0.03) / 2, z * (d / 2 + 0.006)], rot });
			for (const y of [0.13, h - 0.16]) body.add(stud(0.02), { color: rivet, at: [x, y, z * (d / 2 + 0.02)], rot });
		}
	}
	// The rim the lid shuts on, proud of the straps.
	const rim = { color: band, edge: bandEdge, vary: 0.04 };
	for (const z of [-1, 1]) board(body, w + 0.06, 0.06, 0.04, { ...rim, at: [0, h - 0.026, z * (d / 2 + 0.012)], rot: z > 0 ? [0, 0, 0] : BACK });
	for (const s of [-1, 1]) board(body, d - 0.016, 0.06, 0.04, { ...rim, at: [s * (w / 2 + 0.012), h - 0.026, 0], rot: s > 0 ? RIGHT : LEFT });
	// Corner caps: a plate each way at the foot, a pointed one under the rim.
	const cap = family ? 0.17 : 0.13;
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const rotX = sx > 0 ? RIGHT : LEFT;
			const rotZ = sz > 0 ? ([0, 0, 0] as V3) : BACK;
			for (const y of [foot + cap / 2 - 0.02, h - 0.06 - cap / 2]) {
				board(body, cap, cap, 0.02, { ...rim, at: [sx * (w / 2 - cap / 2 + 0.013), y, sz * (d / 2 + 0.008)], rot: rotZ });
				board(body, cap, cap, 0.02, { ...rim, at: [sx * (w / 2 + 0.008), y - 0.003, sz * (d / 2 - cap / 2 + 0.016)], rot: rotX });
				body.add(stud(0.018), { color: rivet, at: [sx * (w / 2 - cap / 2 + 0.018), y, sz * (d / 2 + 0.017)], rot: rotZ });
				body.add(stud(0.018), { color: rivet, at: [sx * (w / 2 + 0.017), y, sz * (d / 2 - cap / 2 + 0.016)], rot: rotX });
			}
			body.add(family ? new IcosahedronGeometry(0.085, 0) : new CylinderGeometry(0.06, 0.05, 0.07, 6), { color: shade(band, 0.75), top: band, at: [sx * (w / 2 - 0.06), family ? 0.055 : 0.035, sz * (d / 2 - 0.06)], scale: family ? [1, 0.7, 1] : undefined });
		}
		// A drop handle on each end.
		board(body, 0.16, 0.07, 0.02, { ...rim, at: [sx * (w / 2 + 0.006), h * 0.56, 0], rot: sx > 0 ? RIGHT : LEFT });
		body.add(new TorusGeometry(0.075, 0.014, 4, 7, Math.PI), { color: bandEdge, at: [sx * (w / 2 + 0.03), h * 0.56, 0], rot: [0, HALF, Math.PI] });
	}
	if (family) {
		// Gold lozenges between the straps, a ruby in each.
		for (const x of [-0.2, 0.2]) {
			body.add(new OctahedronGeometry(0.075, 0), { color: 0xc89828, top: 0xffdc78, at: [x, h * 0.42, d / 2], scale: [0.85, 1.25, 0.25] });
			body.add(new OctahedronGeometry(0.028, 0), { color: 0xff5a4a, at: [x, h * 0.42, d / 2 + 0.018], scale: [1, 1, 0.7] });
		}
	}
	// Lock plate with its keyhole.
	const lockW = family ? 0.24 : 0.2;
	board(body, lockW, 0.22, 0.04, { color: BRASS, edge: 0xffe08a, worn: 0.018, vary: 0, at: [0, h - 0.15, d / 2 + 0.025] });
	const keyY = h - 0.18;
	body.add(new CylinderGeometry(0.026, 0.026, 0.01, 7), { color: HOLE, at: [0, keyY, d / 2 + 0.046], rot: [HALF, 0, 0] });
	body.add(convex([[[-0.011, 0, 0], [0.011, 0, 0], [0.02, -0.055, 0], [-0.02, -0.055, 0]], [[0, 0, -1]]]), { color: HOLE, at: [0, keyY, d / 2 + 0.054] });
	for (const x of [-1, 1]) body.add(stud(0.014), { color: 0xfff0b0, at: [x * (lockW / 2 - 0.03), h - 0.235, d / 2 + 0.044] });
	const group = new Group();
	group.name = family ? 'kit:family-chest' : 'kit:chest';
	group.add(body.build(`${group.name}:body`));

	const lp = new Parts(seed + 1);
	let lining: Mesh | null = null;
	// The lid sits on the rim: an arch of staves, hollow underneath.
	const lift = 0.012;
	const rise = d * 0.44;
	const arch: Arch = (a, out = 0) => [d / 2 + Math.cos(a) * (d / 2 + out), lift + Math.sin(a) * (rise + out)];
	const staves = 7;
	const thick = 0.04;
	for (let i = 0; i < staves; i++) {
		const [a0, a1] = [(i / staves) * Math.PI, ((i + 1) / staves) * Math.PI];
		const e = 0.045;
		const k = 1 + (p01(lp) - 0.5) * 0.26;
		// Wood and its worn edges, so the seams between staves catch the light.
		lp.add(prism([arch(a0, -thick), arch(a0, -0.014), arch(a0 + e, 0), arch(a1 - e, 0), arch(a1, -0.014), arch(a1, -thick)], w - 0.02), { color: shade(lidWood, k * 0.85), top: shade(lidWood, k * 1.12), tint: 0.03 });
	}
	// Boarded ends, set in from the staves.
	const endArc = Array.from({ length: 8 }, (_, i) => arch(0.05 + (i / 7) * (Math.PI - 0.1), -thick + 0.004));
	for (const s of [-1, 1]) {
		lp.add(prism(endArc, 0.04), { color: shade(lidWood, 0.6), top: shade(lidWood, 0.95), at: [s * (w / 2 - 0.045), 0, 0] });
		for (const g of archStrap(arch, 0.07, 0.016, staves, -thick - 0.004)) lp.add(g, { color: shade(band, 0.95), top: bandEdge, at: [s * (w / 2 - 0.022), 0, 0], tint: 0.04 });
		lp.add(family ? new OctahedronGeometry(0.07, 0) : new CylinderGeometry(0.05, 0.06, 0.03, 6), { color: band, at: [s * (w / 2 - 0.02), rise * 0.45, d / 2], rot: [0, 0, HALF], scale: family ? [1, 0.5, 1] : undefined });
	}
	for (const x of straps) {
		for (const g of archStrap(arch, 0.1, 0.022, staves)) lp.add(g, { color: band, top: bandEdge, at: [x, 0, 0], tint: 0.04 });
		for (const i of [0, 1, 2, 3, 4, 5, 6]) {
			const a = ((i + 0.5) / staves) * Math.PI;
			const [z0, y0] = arch((i / staves) * Math.PI, 0.022);
			const [z1, y1] = arch(((i + 1) / staves) * Math.PI, 0.022);
			lp.add(stud(0.02), { color: rivet, at: [x, (y0 + y1) / 2, (z0 + z1) / 2], rot: [-Math.atan2(z0 - z1, y1 - y0) + (a > Math.PI ? Math.PI : 0), 0, 0] });
		}
		// Hinge knuckles along the back edge.
		for (const e of [-0.035, 0, 0.035]) lp.add(new CylinderGeometry(0.022, 0.022, 0.03, 6), { color: e ? band : bandEdge, at: [x + e, 0.006, -0.028], rot: [0, 0, HALF] });
	}
	// Under the lid.
	if (family) {
		lp.add(quilted(w - 0.14, d - 0.12, 7, 4, 0.045), { color: 0xc03a3a, at: [0, lift + 0.05, d / 2], rot: [HALF, 0, 0], tint: 0.06 });
		lp.add(new TorusGeometry(0.1, 0.014, 4, 10), { color: BRASS, at: [0, lift + 0.012, d / 2], rot: [HALF, 0, 0] });
		lp.add(new OctahedronGeometry(0.06, 0), { color: 0xffdc78, at: [0, lift + 0.01, d / 2], scale: [1, 0.35, 1] });
		// A gilt ridge along the crown.
		lp.add(new CylinderGeometry(0.022, 0.022, w - 0.1, 5, 1, true), { color: BRASS, top: BRASS, at: [0, lift + rise * 0.985, d / 2], rot: [0, 0, HALF] });
		for (const x of [-0.16, 0, 0.16]) lp.add(new OctahedronGeometry(0.045, 0), { color: 0xc89828, top: 0xffe08a, at: [x, lift + rise + 0.012, d / 2] });
	} else {
		// The same sackcloth under the staves and on the boarded ends.
		const cloth = new Parts(seed + 2);
		for (const g of archStrap(arch, w - 0.13, -thick - 0.004, staves, -thick - 0.012)) cloth.add(g, { ...LINEN });
		linenMaterial ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, emissive: 0xff8c30, emissiveIntensity: LINEN_GLOW });
		lining = cloth.build('kit:chest:lining', linenMaterial);
		lining.castShadow = false;
		lining.visible = false;
	}
	// The hasp hangs in front of the lock plate.
	board(lp, family ? 0.16 : 0.13, 0.13, 0.035, { color: BRASS, edge: 0xffe08a, vary: 0, at: [0, 0.005, d + 0.052 + PROUD] });
	if (family) {
		// The crest: a shield with the family's ruby.
		const z = d + 0.082;
		lp.add(convex([[[-0.075, 0.09, 0], [0.075, 0.09, 0], [0, 0.03, 0.025]], [[0.075, 0.09, 0], [0.08, 0, 0], [0, 0.03, 0.025]], [[0.08, 0, 0], [0, -0.09, 0], [0, 0.03, 0.025]], [[0, -0.09, 0], [-0.08, 0, 0], [0, 0.03, 0.025]], [[-0.08, 0, 0], [-0.075, 0.09, 0], [0, 0.03, 0.025]], [[0, 0, -0.02]]]), { color: 0xd09a28, top: 0xffe08a, at: [0, 0.05, z] });
		lp.add(new OctahedronGeometry(0.036, 0), { color: PALETTE.family, top: 0xff6a5a, at: [0, 0.075, z + 0.018], scale: [1, 1.2, 0.6] });
	} else {
		lp.add(new TorusGeometry(0.026, 0.009, 4, 7), { color: 0xffe08a, at: [0, -0.01, d + 0.084] });
	}
	const lid = new Group();
	lid.name = 'lid';
	lid.position.set(0, h, -d / 2);
	lid.add(lp.build(`${group.name}:lid`));
	if (lining) lid.add(lining);
	group.add(lid);
	const open = (share: number): void => {
		lid.rotation.x = -share * 1.9;
		if (lining) lining.visible = share > 0.02;
	};
	return { group, lid, open };
}

const p01 = (p: Parts): number => p.rng.next();

/** The pole the family chest's banner flies from, 2.2 m, standing on the floor. */
export function flagpole(): Group {
	const p = new Parts(1);
	p.add(turned([[0.11, 0], [0.11, 0.05], [0.06, 0.09], [0.045, 0.16]], 8), { color: PALETTE.stoneDark, top: PALETTE.stone });
	p.add(new CylinderGeometry(0.032, 0.042, 2.1, 7, 1, true), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, 1.13, 0] });
	for (const y of [0.6, 1.65]) p.add(hoop(0.04, y, 0.05, 0.012, 7), { color: PALETTE.familyGold });
	p.add(new OctahedronGeometry(0.075, 0), { color: 0xb88420, top: 0xffe08a, at: [0, 2.24, 0], scale: [0.8, 1.5, 0.8] });
	return wrap('kit:flagpole', p);
}

/** The village bank: an iron-bound strongbox on dressed stone, a brass coin slot in its lid, and a hanging coin for a sign. */
export function bank({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	// A plinth of dressed blocks.
	p.add(new BoxGeometry(1.14, 0.17, 0.84), { color: PALETTE.stoneDark, at: [0, 0.085, 0] });
	const stone = { color: PALETTE.stoneDark, top: PALETTE.stone, worn: 0.022, vary: 0.16 } as const;
	for (const z of [-1, 1]) for (let i = 0; i < 4; i++) board(p, 0.29, 0.18, 0.06, { ...stone, at: [-0.45 + i * 0.3, 0.09, z * 0.42], rot: z > 0 ? [0, 0, 0] : BACK });
	for (const s of [-1, 1]) for (let i = 0; i < 3; i++) board(p, 0.27, 0.18, 0.06, { ...stone, at: [s * 0.57, 0.09, -0.28 + i * 0.28], rot: s > 0 ? RIGHT : LEFT });
	for (let i = 0; i < 3; i++) board(p, 0.4, 0.88, 0.04, { ...stone, color: PALETTE.stone, sides: 'open', at: [-0.4 + i * 0.4, 0.19, 0], rot: UP });
	// The box: boards between iron corners.
	const [y0, w, h, d] = [0.21, 1.05, 0.62, 0.75];
	const oak = 0x5c3c2e;
	p.add(new BoxGeometry(w - 0.06, h, d - 0.06), { color: 0x241812, at: [0, y0 + h / 2, 0] });
	for (let i = 0; i < 3; i++) {
		const y = y0 + (i + 0.5) * (h / 3);
		for (const z of [-1, 1]) board(p, w, h / 3 - 0.008, 0.05, { color: oak, sides: 'face', at: [0, y, z * (d / 2 - 0.025)], rot: z > 0 ? [0, 0, 0] : BACK, vary: 0.16 });
		for (const s of [-1, 1]) board(p, d, h / 3 - 0.008, 0.05, { color: oak, sides: 'face', at: [s * (w / 2 - 0.025), y, 0], rot: s > 0 ? RIGHT : LEFT, vary: 0.16 });
	}
	// A heavy lid over it, a slot in the middle.
	const top = y0 + h;
	board(p, w + 0.08, d + 0.08, 0.08, { color: 0x6e4a38, worn: 0.03, at: [0, top + 0.04, 0], rot: UP });
	const straps = [-0.38, 0.38];
	const iron = { color: IRON, edge: 0xa09a90, vary: 0.05 } as const;
	for (const x of straps) {
		board(p, 0.1, d + 0.12, 0.03, { ...iron, at: [x, top + 0.082, 0], rot: UP });
		for (const z of [-1, 1]) {
			const rot = z > 0 ? ([0, 0, 0] as V3) : BACK;
			board(p, 0.092, h + 0.08, 0.03, { ...iron, at: [x, y0 + h / 2 + 0.05, z * (d / 2 + 0.05)], rot });
			for (const y of [0.32, 0.55, 0.78]) p.add(stud(0.022), { color: 0xaca69c, at: [x, y, z * (d / 2 + 0.063)], rot });
			p.add(stud(0.022), { color: 0xaca69c, at: [x, top + 0.095, z * 0.27], rot: UP });
		}
	}
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			board(p, 0.09, h, 0.02, { ...iron, at: [sx * (w / 2 - 0.035), y0 + h / 2, sz * (d / 2 + 0.006)], rot: sz > 0 ? [0, 0, 0] : BACK });
			board(p, 0.09, h, 0.02, { ...iron, at: [sx * (w / 2 + 0.006), y0 + h / 2, sz * (d / 2 - 0.043)], rot: sx > 0 ? RIGHT : LEFT });
		}
	}
	board(p, 0.54, 0.2, 0.03, { color: BRASS, edge: 0xffe08a, worn: 0.02, vary: 0, at: [0, top + 0.085, 0], rot: UP });
	p.add(new BoxGeometry(0.4, 0.012, 0.055), { color: 0x14100e, at: [0, top + 0.1, 0] });
	for (const x of [-1, 1]) p.add(stud(0.016), { color: 0xfff0b0, at: [x * 0.235, top + 0.1, 0], rot: UP });
	// A padlock on its hasp.
	board(p, 0.12, 0.2, 0.03, { ...iron, at: [0, top - 0.03, d / 2 + 0.055] });
	p.add(new TorusGeometry(0.055, 0.014, 4, 8, Math.PI), { color: 0xaca69c, at: [0, top - 0.12, d / 2 + 0.085] });
	board(p, 0.17, 0.14, 0.06, { color: BRASS, edge: 0xffe08a, worn: 0.02, vary: 0, at: [0, top - 0.19, d / 2 + 0.085] });
	p.add(new CylinderGeometry(0.02, 0.02, 0.01, 6), { color: HOLE, at: [0, top - 0.19, d / 2 + 0.117], rot: [HALF, 0, 0] });
	raiseCoin(p, 0.75, seed);
	return wrap('kit:bank', p);
}

/** A great coin on a post: the family's coins go here. */
function raiseCoin(p: Parts, x: number, seed: number): void {
	const post: [number, number] = [x, 0];
	p.add(turned([[0.1, 0], [0.11, 0.06], [0.07, 0.12]], 7), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [post[0], 0, 0] });
	// A turned post, split as it dried, with an iron fork holding the coin.
	p.add(turned([[0.066, 0.08], [0.074, 0.16], [0.056, 0.24], [0.052, 0.86], [0.068, 0.9], [0.068, 0.94], [0.052, 0.98], [0.046, 1.38], [0.06, 1.41], [0.001, 1.47]], 8, 0.03, seed), { color: PALETTE.timberDark, top: 0x9a663c, at: [post[0], 0, 0], tint: 0.1 });
	for (const [a, y, l] of [[0.2, 0.3, 0.42], [-0.5, 1.02, 0.3], [0.9, 0.42, 0.34]] as const) p.add(tapered([[Math.sin(a) * 0.052, y, Math.cos(a) * 0.052], [Math.sin(a) * 0.051, y + l / 2, Math.cos(a) * 0.051], [Math.sin(a) * 0.047, y + l, Math.cos(a) * 0.047]], 0.006, 0.003, 2, 3), { color: 0x2a1a10, at: [post[0], 0, 0] });
	for (const y of [0.5, 1.3]) p.add(hoop(0.05, y, 0.05, 0.012, 8), { color: IRON, at: [post[0], 0, 0] });
	for (const s of [-1, 1]) p.add(tapered([[s * 0.04, 1.3, 0.01], [s * 0.15, 1.38, 0.01], [s * 0.27, 1.52, 0.01], [s * 0.33, 1.68, 0.01]], 0.017, 0.009, 5, 5), { color: IRON, top: 0x9a948c, at: [post[0], 0, 0] });
	const coin: V3 = [x, 1.75, 0.03];
	p.add(turned([[0.001, -0.03], [0.3, -0.03], [0.32, -0.01], [0.32, 0.02], [0.295, 0.04], [0.245, 0.04], [0.23, 0.018], [0.001, 0.018]], 18), { color: 0xc89020, top: 0xf0bc48, at: coin, rot: [HALF, 0, 0], tint: 0.04 });
	p.add(star(0.17, 0.085, 0.035), { color: 0xffe08a, at: [coin[0], coin[1], coin[2] + 0.02], tint: 0.03 });
}

/** The bank's sign by itself, where coins mend something. */
export function coinSign({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	raiseCoin(p, 0, seed);
	return wrap('kit:coin-sign', p);
}

/** A raised five-point star facing +z: the mark on the kingdom's coins. */
export function star(outer: number, inner: number, depth: number, points = 5): ReturnType<typeof convex> {
	const ring = Array.from({ length: points * 2 }, (_, i): V3 => {
		const a = (i / (points * 2)) * Math.PI * 2;
		const r = i % 2 ? inner : outer;
		return [Math.sin(a) * r, Math.cos(a) * r, 0];
	});
	return convex([...ring.map((v, i): V3[] => [v, ring[(i + 1) % ring.length]!, [0, 0, depth]]), [[0, 0, -depth]]]);
}

/** Something to stand on a shelf at (x, y, z), under `room` tall. */
function shelved(p: Parts, x: number, y: number, z: number, room: number): void {
	const pick = p.rng.next();
	const tone = [PALETTE.clay, 0x5a7a9a, 0xd8c098, 0x6a8a4a][Math.floor(p.rng.next() * 4)] ?? PALETTE.clay;
	const at: V3 = [x, y, z];
	const turn: V3 = [0, p.rng.next() * 6, 0];
	const k = Math.min(1, room / 0.36);
	const scale: V3 = [1, k, 1];
	if (pick < 0.32) {
		// A glazed jar, lidded.
		p.add(turned([[0.08, 0], [0.13, 0.06], [0.135, 0.14], [0.085, 0.2], [0.09, 0.22]], 8), { color: shade(tone, 0.7), top: tone, at, scale });
		p.add(turned([[0.1, 0], [0.1, 0.02], [0.03, 0.045], [0.035, 0.07], [0.001, 0.08]], 8), { color: 0xb08050, at: [x, y + 0.215 * k, z], scale });
	} else if (pick < 0.52) {
		// Two bottles, corked.
		for (const s of [-1, 1]) {
			const o: V3 = [x + s * 0.03, y, z + s * 0.075];
			p.add(turned([[0.05, 0], [0.055, 0.02], [0.055, 0.14], [0.02, 0.2], [0.022, 0.27]], 6), { color: s > 0 ? 0x2e5a3a : 0x6a3a24, top: s > 0 ? 0x5a9a62 : 0xa8683a, at: o, scale });
			p.add(new CylinderGeometry(0.018, 0.016, 0.04, 5), { color: 0xd8b888, at: [o[0], y + 0.28 * k, o[2]] });
		}
	} else if (pick < 0.76) {
		// A tied sack of meal.
		p.add(turned([[0.09, 0], [0.145, 0.05], [0.13, 0.15], [0.045, 0.22], [0.08, 0.28]], 9, 0.05, x * 9 + z * 7), { color: 0x9a7c50, top: 0xdcc090, at, rot: turn, scale });
		p.add(hoop(0.05, 0.22, 0.025, 0.012, 7), { color: PALETTE.terracotta, at, scale });
	} else if (pick < 0.9) {
		// A round of cheese with a wedge out.
		p.add(new CylinderGeometry(0.14, 0.145, 0.1, 9, 1, false, 0, Math.PI * 1.7), { color: 0xc88a2a, top: 0xf0c860, at: [x, y + 0.05, z], rot: turn });
		const cut = (a: number): V3[] => [[0, 0, 0], [Math.sin(a) * 0.142, 0, Math.cos(a) * 0.142], [Math.sin(a) * 0.14, 0.1, Math.cos(a) * 0.14], [0, 0.1, 0]];
		const a = Math.PI * 1.7;
		p.add(convex([cut(0), [[Math.sin(a / 2) * 0.1, 0.05, Math.cos(a / 2) * 0.1]]]), { color: 0xf8e098, at, rot: turn });
		p.add(convex([cut(a), [[Math.sin(a / 2) * 0.1, 0.05, Math.cos(a / 2) * 0.1]]]), { color: 0xf8e098, at, rot: turn });
	} else {
		// Books, or a stack of ledgers.
		for (const [i, c] of [PALETTE.family, 0x3d5f8a, 0x4c7a2c].entries()) board(p, 0.2 - i * 0.02, 0.15, 0.045, { color: c, edge: 0xe8d8b0, at: [x, y + 0.024 + i * 0.046, z], rot: [-HALF, turn[1] * 0.1 + i * 0.25, 0] });
	}
}

/** Storeroom shelving: posts, boards and braces, stocked with jars, bottles, sacks and cheese. */
export function shelf({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const [len, deep] = along ? [w, d] : [d, w];
	// Built along x, turned to face down a deep footprint.
	const spin = along ? 0 : HALF;
	const place = (x: number, y: number, z: number): V3 => (along ? [x, y, z] : [z, y, -x]);
	const bays = Math.max(1, Math.round(len / 1.7));
	for (let i = 0; i <= bays; i++) {
		const x = -len / 2 + 0.04 + (i / bays) * (len - 0.08);
		for (const s of [-1, 1]) board(p, 0.08, h, 0.07, { color: PALETTE.timberDark, top: 0x6a4228, at: place(x, h / 2, s * (deep / 2 - 0.035)), rot: [0, spin + (s > 0 ? 0 : Math.PI), 0] });
		board(p, deep - 0.14, 0.06, 0.05, { color: PALETTE.timberDark, at: place(x, h - 0.12, 0), rot: [0, spin + HALF, 0] });
	}
	for (let y = 0.25; y < h; y += 0.6) {
		// Two boards deep, resting on ledgers, clear of the posts' faces.
		for (const s of [-1, 1]) board(p, len - 0.02, (deep - 2 * PROUD) / 2 - 0.006, 0.045, { color: PALETTE.timber, at: place(0, y, s * (deep / 4 - PROUD / 2)), rot: along ? UP : [-HALF, spin, 0] });
		const room = Math.min(0.5, h * 1.05 - y - 0.03);
		const n = Math.round(len / 0.4);
		for (let i = 0; i < n; i++) {
			if (p.rng.next() < 0.22) continue;
			const x = -len / 2 + (i + 0.5) * (len / n) + (p.rng.next() - 0.5) * 0.05;
			const at = place(x, y + 0.022, (p.rng.next() - 0.5) * Math.max(0, deep - 0.42));
			shelved(p, at[0], at[1], at[2], room);
		}
	}
	return wrap('kit:shelf', p);
}

/** A watering trough: boards on skids, bound in iron, brimming, with a dipper hooked on the rim. */
export function trough({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const wall = Math.min(0.07, d * 0.12);
	const foot = Math.min(0.09, h * 0.18);
	const rows = 3;
	const rowH = (h - foot) / rows;
	const oak = { color: PALETTE.timberDark, top: PALETTE.timber, vary: 0.16, worn: 0.016 } as const;
	for (let i = 0; i < rows; i++) {
		const y = foot + (i + 0.5) * rowH;
		for (const z of [-1, 1]) board(p, w, rowH, wall, { ...oak, at: [0, y, z * (d / 2 - wall / 2 - p.rng.next() * 0.008)], rot: z > 0 ? [0, 0, 0] : BACK });
		for (const s of [-1, 1]) board(p, d - 2 * wall - 0.018, rowH, wall, { ...oak, at: [s * (w / 2 - wall / 2 - p.rng.next() * 0.008), y, 0], rot: s > 0 ? RIGHT : LEFT });
	}
	// Skids under it.
	for (const s of [-1, 1]) board(p, 0.14, d + 0.02, foot, { color: PALETTE.timberDark, at: [s * w * 0.36, foot / 2, 0], rot: UP });
	const water = h - 0.075;
	p.add(new BoxGeometry(w - 2 * wall, 0.02, d - 2 * wall), { color: PALETTE.water, top: 0x6ab0d0, at: [0, water, 0], tint: 0 });
	// Light on the water: two broken ripples.
	const pool = Math.min(w, d) - 2 * wall;
	for (const [x, r] of [[-w * 0.2, pool * 0.26], [w * 0.17, pool * 0.18]] as const) {
		for (const a of [0.2, 2.6, 4.5]) p.add(arcFlat(r, r + 0.018, a, a + 1.5), { color: 0xb8e0ec, at: [x, water + 0.014, 0], tint: 0 });
	}
	// Iron straps up each face and over the rim, riveted.
	const iron = { color: IRON, edge: 0x8c857c, vary: 0.05 } as const;
	const xs = w > 1.6 ? [-w / 3, 0, w / 3] : [-w / 3, w / 3];
	for (const x of xs) {
		for (const z of [-1, 1]) {
			const rot = z > 0 ? ([0, 0, 0] as V3) : BACK;
			board(p, 0.07, h - foot + 0.012, 0.02, { ...iron, at: [x, foot + (h - foot) / 2 + 0.006, z * (d / 2 + 0.008)], rot });
			board(p, 0.06, wall + 0.03, 0.02, { ...iron, at: [x, h + 0.008, z * (d / 2 - wall / 2)], rot: UP });
			for (const y of [foot + rowH * 0.5, h - rowH * 0.5]) p.add(stud(), { color: 0xa09a90, at: [x, y, z * (d / 2 + 0.018)], rot });
		}
	}
	// Moss where it drips.
	for (let i = 0; i < Math.round(w * 2); i++) p.add(lumpy(new IcosahedronGeometry(0.06, 0), 0.35, seed + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [(p.rng.next() - 0.5) * w * 0.9, 0.03, (p.rng.next() < 0.7 ? 1 : -1) * (d / 2 + 0.02)], scale: [1.4, 0.7, 0.9] });
	if (w > 1.6) {
		// The dipper, its bowl on the water.
		p.add(turned([[0.05, 0], [0.085, 0.03], [0.09, 0.08], [0.075, 0.08], [0.06, 0.03], [0.001, 0.02]], 8), { color: 0x8a5a34, top: 0xc8965a, at: [w * 0.02, water - 0.01, -0.02] });
		p.add(tapered([[w * 0.02, water + 0.06, 0.05], [w * 0.05, h + 0.03, d * 0.3], [w * 0.07, h + 0.035, d / 2 + 0.05]], 0.016, 0.02, 3, 5), { color: 0xb07c48 });
	}
	return wrap('kit:trough', p);
}

/** A flat arc facing up. */
function arcFlat(r0: number, r1: number, a0: number, a1: number): ReturnType<typeof convex> {
	const n = 4;
	const at = (r: number, i: number): V3 => {
		const a = a0 + ((a1 - a0) * i) / n;
		return [Math.sin(a) * r, 0, Math.cos(a) * r];
	};
	return convex([...Array.from({ length: n }, (_, i): V3[] => [at(r0, i), at(r1, i), at(r1, i + 1), at(r0, i + 1)]), [[0, -1, 0]]]);
}

/** The stash's rim, metres: `stashLid` hinges here. */
export const STASH_HINGE = { y: 0.62, z: -0.42 };

/**
 * The grandfather's chest: a stone coffer, mossed over, bound in iron with the family's crest on its
 * lock, hollow and lined in crimson for the blade. Open on top; `stashLid` closes it.
 */
export function stashChest({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const [w, d] = [1.2, 0.8];
	const [y0, top] = [0.2, STASH_HINGE.y];
	const wall = 0.11;
	// A sunken step of rough slabs.
	for (const [x, z, sx, sz] of [[-0.35, 0.02, 0.62, 0.92], [0.33, -0.03, 0.64, 0.86]] as const) p.add(lumpy(new BoxGeometry(sx, 0.2, sz), 0.05, seed + Math.round(x * 10)), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [x, 0.1, z] });
	const stone = { color: 0x6a5e58, top: 0xa49a8e, worn: 0.024, vary: 0.13 } as const;
	const h = top - y0;
	for (const [i, y] of [y0 + h * 0.27, y0 + h * 0.77].entries()) {
		const rowH = i ? h * 0.46 : h * 0.54;
		const cut = i ? 0.12 : -0.14;
		for (const z of [-1, 1]) {
			const rot = z > 0 ? ([0, 0, 0] as V3) : BACK;
			board(p, w / 2 + cut, rowH, wall, { ...stone, at: [-w / 4 + cut / 2, y, z * (d / 2 - wall / 2)], rot });
			board(p, w / 2 - cut, rowH, wall, { ...stone, at: [w / 4 + cut / 2, y, z * (d / 2 - wall / 2 - 0.006)], rot });
		}
		for (const s of [-1, 1]) board(p, d - 2 * wall - 0.014, rowH, wall, { ...stone, at: [s * (w / 2 - wall / 2 - 0.004), y, 0], rot: s > 0 ? RIGHT : LEFT });
	}
	// Crimson lining, a bed for the blade.
	const [iw, id] = [w - 2 * wall, d - 2 * wall];
	p.add(quilted(iw, id, 6, 3, 0.05), { color: 0xa82a2a, at: [0, y0 + 0.08, 0], rot: UP, tint: 0.07 });
	const lining = { color: 0x5a1018, top: 0xb03030 };
	p.add(quilted(iw, h - 0.12, 6, 1, 0.02), { ...lining, at: [0, y0 + 0.08 + (h - 0.12) / 2, -id / 2 + 0.004] });
	for (const s of [-1, 1]) p.add(quilted(id, h - 0.12, 3, 1, 0.02), { ...lining, at: [s * (iw / 2 - 0.008), y0 + 0.08 + (h - 0.12) / 2, 0], rot: s > 0 ? LEFT : RIGHT });
	for (const z of [-1, 1]) p.add(new CylinderGeometry(0.014, 0.014, iw, 5, 1, true), { color: PALETTE.familyGold, at: [0, top - 0.03, z * (id / 2 - 0.004)], rot: [0, 0, HALF] });
	// Iron straps, old and heavy.
	const iron = { color: IRON, edge: 0x8c857c, vary: 0.06 } as const;
	for (const x of [-0.42, 0.42]) {
		for (const z of [-1, 1]) {
			const rot = z > 0 ? ([0, 0, 0] as V3) : BACK;
			board(p, 0.11, h - 0.004, 0.03, { ...iron, at: [x, y0 + h / 2 - 0.004, z * (d / 2 + 0.008)], rot });
			for (const y of [y0 + 0.08, top - 0.08]) p.add(stud(0.022), { color: 0xaca69c, at: [x, y, z * (d / 2 + 0.022)], rot });
		}
	}
	// The crest: a gold boss, the family's red shield on it.
	const crest: V3 = [0, 0.42, d / 2 + 0.01];
	p.add(turned([[0.17, -0.01], [0.17, 0.02], [0.145, 0.04], [0.12, 0.03], [0.001, 0.03]], 12), { color: 0xa87820, top: 0xf0c050, at: crest, rot: [HALF, 0, 0] });
	p.add(convex([[[-0.07, 0.08, 0], [0.07, 0.08, 0], [0, 0.01, 0.03]], [[0.07, 0.08, 0], [0.065, -0.02, 0], [0, 0.01, 0.03]], [[0.065, -0.02, 0], [0, -0.09, 0], [0, 0.01, 0.03]], [[0, -0.09, 0], [-0.065, -0.02, 0], [0, 0.01, 0.03]], [[-0.065, -0.02, 0], [-0.07, 0.08, 0], [0, 0.01, 0.03]], [[0, 0, -0.03]]]), { color: 0x8a1c1c, top: 0xd84040, at: [0, crest[1], crest[2] + 0.036] });
	// Moss creeping up from the step, and a fern at one corner.
	for (let i = 0; i < 7; i++) {
		const a = p.rng.next() * Math.PI * 2;
		p.add(lumpy(new IcosahedronGeometry(0.11, 0), 0.35, seed + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [Math.sin(a) * 0.66, 0.17 + p.rng.next() * 0.05, Math.cos(a) * 0.46], scale: [1.3, 0.6, 1.1] });
	}
	const side = seed % 2 ? 1 : -1;
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		const [x, z] = [Math.sin(a), Math.cos(a)];
		p.add(tapered([[0, 0, 0], [x * 0.09, 0.15, z * 0.09], [x * 0.2, 0.13, z * 0.2]], 0.026, 0.004, 3, 3), { color: PALETTE.leafDark, top: PALETTE.leafLight, at: [side * 0.64, 0.14, 0.42] });
	}
	return wrap('kit:stash-chest', p);
}

/** The stash's lid, its origin on the hinge at `STASH_HINGE`: a dressed slab, iron-bound and mossy, lined under. */
export function stashLid({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed + 1);
	const [w, d, z] = [1.28, 0.88, 0.42];
	const stone = { color: 0x8a8076, worn: 0.03, vary: 0.05 } as const;
	board(p, w, d, 0.1, { ...stone, at: [0, 0.055, z], rot: UP });
	board(p, w - 0.24, d - 0.2, 0.05, { ...stone, color: 0xa0968a, sides: 'open', at: [0, 0.128, z], rot: UP });
	const iron = { color: IRON, edge: 0x8c857c, vary: 0.05 } as const;
	for (const x of [-0.42, 0.42]) {
		board(p, 0.11, d - 0.17, 0.02, { ...iron, at: [x, 0.158, z], rot: UP });
		for (const s of [-1, 1]) {
			board(p, 0.11, 0.11, 0.02, { ...iron, at: [x, 0.112, z + s * (d / 2 - 0.045)], rot: UP });
			board(p, 0.11, 0.105, 0.02, { ...iron, at: [x, 0.059, z + s * (d / 2 + 0.004)], rot: s > 0 ? [0, 0, 0] : BACK });
			p.add(stud(0.022), { color: 0xaca69c, at: [x, 0.167, z + s * 0.25], rot: UP });
		}
		p.add(new CylinderGeometry(0.03, 0.03, 0.14, 6), { color: IRON, at: [x, 0.005, -0.045], rot: [0, 0, HALF] });
	}
	// The crest again, cut into the slab.
	p.add(new TorusGeometry(0.17, 0.018, 4, 6), { color: PALETTE.familyGold, at: [0, 0.157, z], rot: [HALF, 0, 0] });
	p.add(new OctahedronGeometry(0.085, 0), { color: PALETTE.family, top: 0xd84040, at: [0, 0.155, z], scale: [0.8, 0.35, 1.2] });
	for (const [x, dz, s] of [[-0.55, 0.3, 0.1], [-0.6, 0.16, 0.07], [0.57, -0.3, 0.11], [0.3, 0.39, 0.07]] as const) p.add(lumpy(new IcosahedronGeometry(s, 0), 0.35, seed + Math.round(x * 9)), { color: PALETTE.leafDark, top: PALETTE.moss, at: [x, 0.11, z + dz], scale: [1.5, 0.45, 1.2] });
	p.add(quilted(w - 0.32, d - 0.32, 6, 3, 0.03), { color: 0xa82a2a, at: [0, -0.002, z], rot: [HALF, 0, 0], tint: 0.07 });
	return wrap('kit:stash-lid', p);
}

/** Cut logs lying along x, 0.9 m long, two under one: someone has been at work. */
export function billets({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	for (const [y, z] of [[0.14, -0.18], [0.14, 0.17], [0.41, 0]] as const) {
		const r = 0.135;
		const x = (p.rng.next() - 0.5) * 0.08;
		p.add(lumpy(new CylinderGeometry(r, r, 0.86, 8, 2, true), 0.03, seed + Math.round(z * 100)), { color: PALETTE.barkDark, top: PALETTE.bark, at: [x, y, z], rot: [0, 0, HALF], tint: 0.14 });
		for (const s of [-1, 1]) {
			p.add(new CylinderGeometry(r * 0.94, r * 1.02, 0.03, 8), { color: 0xd8a868, at: [x + s * 0.43, y, z], rot: [0, 0, -s * HALF] });
			p.add(new LatheGeometry([new Vector2(r * 0.42, 0), new Vector2(r * 0.55, 0)].reverse(), 8), { color: 0xa87440, at: [x + s * 0.4465, y, z], rot: [0, 0, -s * HALF] });
		}
	}
	return wrap('kit:billets', p);
}

/** A carpenter's mallet lying on its side, its handle towards +z. */
export function mallet(): Group {
	const p = new Parts(3);
	board(p, 0.3, 0.17, 0.16, { color: PALETTE.timber, worn: 0.025, at: [0, 0.082, 0], rot: UP });
	for (const x of [-0.1, 0.1]) p.add(new BoxGeometry(0.03, 0.178, 0.19), { color: IRON, at: [x, 0.085, 0] });
	p.add(new CylinderGeometry(0.024, 0.032, 0.48, 6), { color: 0x9a6a3e, top: 0xc8965a, at: [0, 0.075, 0.3], rot: [-HALF, 0, 0] });
	p.add(hoop(0.032, 0.5, 0.06, 0.01, 6), { color: PALETTE.family, at: [0, 0.075, 0], rot: [HALF, 0, 0] });
	return wrap('kit:mallet', p);
}

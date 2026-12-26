import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { lumpy, Parts } from '../kit/parts';
import { Creature, type Point, tapered } from './shapes';

/** One piece and the outline round it. */
export interface Inked {
	body: BufferGeometry;
	outline: BufferGeometry;
}

export interface KeelbackModel {
	/** The crab under the boat, but for its legs and its big claw. Feet at y = 0, facing +z. */
	crab: Inked;
	/** Two sets of three legs that step in turn, in the crab's own space. */
	legs: [BufferGeometry, BufferGeometry];
	/** The big claw, reaching along +z from its shoulder at the origin (`KEELBACK.shoulder`). */
	claw: Inked;
	/** The boat keel up, its rim about y = 0: whole, stove in, then down to its ribs. */
	hulls: [Inked, Inked, Inked];
	/** The ferry lamp's frame, hanging from the origin (`KEELBACK.lamp`), and its glass. */
	lamp: BufferGeometry;
	glass: BufferGeometry;
	/** One broken strake, for the splinters. */
	plank: BufferGeometry;
}

/** Joints, metres. `lamp` is in the boat's space, the rest in the crab's. */
export const KEELBACK = {
	/** Where the boat's middle rests, and the stern edge it tips back on. */
	rest: [0, 0.6, -0.12] as Point,
	stern: [0, 0, -1] as Point,
	shoulder: [0.58, 0.52, 0.42] as Point,
	lamp: [0, 0.2, 1.24] as Point,
} as const;

const SHELL = 0x2c5160;
const SHELL_TOP = 0x6fa3a6;
const JOINT = 0xd08a52;
const TIP = 0xf4e6c4;
const SOFT = 0xd98c84;
const SOFT_TOP = 0xffdcc6;
const DARK = 0x181a20;
const EYE = 0xfff0c0;
const STRAKE = [0x6e4a30, 0x815a3a, 0x745036, 0x8a6242];
const STRAKE_TOP = 0xb48a5c;
const PAINT = 0xd8cfb4;
const INSIDE = 0x2e1f16;
const TIMBER = 0x4e3322;
const MOSS = 0x5e7c34;
const MOSS_TOP = 0xa4b85a;
const BARNACLE = 0xc8bfa8;
const IRON = 0x3c3a40;
const ROPE = 0xc8b07a;

const HALF = 1.12;
const ROWS = 4;
const STATIONS = 8;

/** A point on the upturned boat: `t` from stern (-1) to bow (1), `k` from the keel (0, on top) to the rim (1). */
function hullAt(t: number, k: number, side: number, out = 0): Point {
	const beam = 0.74 * (1 - Math.pow(Math.abs(t), 2.5)) + 0.02;
	const keel = 0.8 - 0.14 * Math.pow(Math.abs(t), 4);
	const rim = 0.02 + 0.2 * t * t;
	return [side * (beam * Math.sin((k * Math.PI) / 2) ** 0.8 + out), keel + (rim - keel) * Math.pow(k, 1.6) + out * 0.3, t * HALF];
}

/** Loose triangles as a geometry. */
class Skin {
	private readonly v: number[] = [];

	/** A quad facing out for the right side (`side` 1) and mirrored for the left. `flip` turns it to face in. */
	quad(a: Point, b: Point, c: Point, d: Point, side: number, flip = false): this {
		if (side > 0 !== flip) this.v.push(...a, ...b, ...c, ...a, ...c, ...d);
		else this.v.push(...a, ...d, ...c, ...a, ...c, ...b);
		return this;
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.v, 3));
		return g;
	}
}

/** Strakes stove in after the first break, as `side:row:station`. */
const HOLED = new Set(['1:1:3', '1:1:4', '1:2:3', '1:2:4', '1:2:5', '-1:2:5', '-1:1:5', '-1:3:6', '1:3:1', '-1:0:2', '-1:1:2']);
/** What still clings to the ribs after the second. */
const CLINGING = new Set(['1:0:1', '1:0:2', '-1:0:4', '-1:0:5', '-1:1:4', '1:3:5', '1:3:6', '-1:3:1', '-1:3:2', '1:1:6', '-1:0:0', '1:0:0']);

/** The boat after `breaks` dash strikes. */
function hull(breaks: 0 | 1 | 2): Inked {
	const c = new Creature(31);
	const on = (side: number, row: number, i: number) => {
		const key = `${side}:${row}:${i}`;
		return breaks === 0 || (breaks === 1 ? !HOLED.has(key) : CLINGING.has(key));
	};
	const at = (i: number) => (i / STATIONS) * 2 - 1;
	for (let row = 0; row < ROWS; row++) {
		for (const side of [-1, 1]) {
			const skin = new Skin();
			const lining = new Skin();
			for (let i = 0; i < STATIONS; i++) {
				if (!on(side, row, i)) continue;
				const [a, b, lo, hi] = [at(i), at(i + 1), row / ROWS, (row + 1) / ROWS];
				// Each strake laps over the one below, so every seam throws a line.
				const [p, q, r, s] = [hullAt(a, lo, side, 0.01), hullAt(b, lo, side, 0.01), hullAt(b, hi, side, 0.045), hullAt(a, hi, side, 0.045)];
				skin.quad(p, q, r, s, side);
				const [u, v] = [hullAt(b, hi, side, -0.01), hullAt(a, hi, side, -0.01)];
				skin.quad(s, r, u, v, side);
				lining.quad(hullAt(a, lo, side, -0.03), hullAt(b, lo, side, -0.03), u, v, side, true);
			}
			// The rim strake keeps its old paint.
			const painted = row === ROWS - 1;
			c.detail(skin.build(), { color: painted ? 0x9c927c : STRAKE[row]!, top: painted ? PAINT : STRAKE_TOP, tint: 0.13 });
			c.detail(lining.build(), { color: INSIDE, top: 0x4a3222 });
		}
	}
	// One smooth boat for the ink line, while there is still a boat to speak of. No line across a hole, or it would fill it.
	if (breaks < 2) {
		const shell = new Skin();
		for (let i = 0; i < STATIONS; i++)
			for (const side of [-1, 1])
				for (let k = 0; k < ROWS; k++) if (on(side, k, i)) shell.quad(hullAt(at(i), k / ROWS, side, 0.03), hullAt(at(i + 1), k / ROWS, side, 0.03), hullAt(at(i + 1), (k + 1) / ROWS, side, 0.03), hullAt(at(i), (k + 1) / ROWS, side, 0.03), side);
		c.silhouette(shell.build());
	}
	// Keel along the top, and the stem and stern posts.
	c.mass(tapered([[0, 0.7, -1.06], [0, 0.85, -0.5], [0, 0.86, 0.5], [0, 0.7, 1.06]], 0.05, 0.05, 6, 4), { color: TIMBER, top: STRAKE_TOP });
	for (const s of [-1, 1]) c.mass(tapered([[0, 0.76, s * 1.02], [0, 0.55, s * 1.17], [0, 0.16, s * 1.2]], 0.06, 0.045, 3, 5), { color: TIMBER, top: STRAKE_TOP });
	if (breaks > 0) {
		for (const t of [-0.66, -0.36, -0.06, 0.24, 0.54]) {
			for (const side of [-1, 1]) {
				const rib = tapered([hullAt(t, 0.03, side, -0.01), hullAt(t, 0.35, side, -0.01), hullAt(t, 0.7, side, -0.01), hullAt(t, 1, side, -0.01)], 0.042, 0.032, 5, 5);
				if (breaks === 2) c.mass(rib, { color: TIMBER, top: STRAKE_TOP });
				else c.detail(rib, { color: TIMBER, top: STRAKE_TOP });
			}
		}
	}
	// River life: moss down one flank and barnacles by the rim. Less of it as the planks go.
	const [mosses, crust] = ([[13, 16], [9, 11], [4, 5]] as const)[breaks];
	for (let i = 0; i < mosses; i++) {
		const [x, y, z] = hullAt(-0.75 + 0.115 * i + c.rng.next() * 0.06, breaks === 2 ? 0.02 : 0.05 + c.rng.next() * 0.35, i % 3 ? -1 : 1, 0.06);
		c.detail(lumpy(new IcosahedronGeometry(0.1 + c.rng.next() * 0.07, 1), 0.2, i), { color: MOSS, top: MOSS_TOP, at: [x, y, z], scale: [1.15, 0.36, 1.3] });
	}
	for (let i = 0; i < crust; i++) {
		const [x, y, z] = hullAt(-0.7 + c.rng.next() * 1.4, breaks === 2 ? 0.03 : 0.55 + c.rng.next() * 0.35, i % 2 ? 1 : -1, 0.045);
		c.detail(new CylinderGeometry(0.02, 0.05, 0.05, 5), { color: BARNACLE, top: TIP, at: [x, y, z], rot: [0, 0, i % 2 ? -1 : 1] });
	}
	// The painter, still knotted round the stem.
	for (let i = 0; i < 2; i++) c.detail(new TorusGeometry(0.075, 0.022, 4, 8), { color: ROPE, at: [0, 0.38 + i * 0.05, 1.19], rot: [Math.PI / 2 - 0.2, 0, i] });
	return c.build(`art:keelback:hull-${breaks}`, 0.045);
}

function crab(): Inked {
	const c = new Creature(17);
	// The front of it is shell...
	c.mass(lumpy(new IcosahedronGeometry(0.5, 2), 0.05, 3), { color: SHELL, top: SHELL_TOP, at: [0, 0.5, 0.35], scale: [1.18, 0.66, 0.92] });
	for (let i = -2; i <= 2; i++) c.detail(new ConeGeometry(0.05, 0.16, 4), { color: SHELL_TOP, top: TIP, at: [i * 0.17, 0.66 - Math.abs(i) * 0.03, 0.78 - Math.abs(i) * 0.07], rot: [1.1, 0, -i * 0.2] });
	// ...and the rest is soft, which is why it wears a boat.
	for (const [y, z, r] of [[0.62, -0.08, 0.5], [0.66, -0.46, 0.42], [0.56, -0.76, 0.31], [0.4, -0.92, 0.2]] as const) {
		c.mass(lumpy(new IcosahedronGeometry(r, 2), 0.03, 9), { color: SOFT, top: SOFT_TOP, at: [0, y, z], scale: [1.1, 0.85, 0.8] });
	}
	for (const [y, z, r] of [[0.65, -0.27, 0.46], [0.62, -0.63, 0.36]] as const) c.detail(new TorusGeometry(r, 0.03, 4, 14), { color: SOFT, at: [0, y - 0.03, z], scale: [1.08, 0.85, 1] });
	// Mouthparts and feelers.
	for (const s of [-1, 1]) {
		c.detail(tapered([[s * 0.16, 0.42, 0.76], [s * 0.18, 0.28, 0.9], [s * 0.05, 0.2, 0.9]], 0.06, 0.02, 4, 5), { color: SHELL, top: JOINT });
		c.detail(tapered([[s * 0.12, 0.6, 0.8], [s * 0.4, 0.86, 1.15], [s * 0.72, 0.8, 1.4]], 0.022, 0.006, 6, 4), { color: JOINT });
		// Eyes on stalks, peering out either side of the stem under one cross brow each.
		c.mass(tapered([[s * 0.2, 0.55, 0.74], [s * 0.27, 0.74, 0.98], [s * 0.3, 0.95, 1.05]], 0.06, 0.05, 4, 6), { color: SHELL, top: JOINT });
		c.mass(new SphereGeometry(0.115, 10, 7), { color: EYE, tint: 0, at: [s * 0.3, 1.0, 1.07] });
		c.detail(new SphereGeometry(0.055, 8, 6), { color: DARK, tint: 0, at: [s * 0.285, 0.99, 1.155] });
		c.detail(tapered([[s * 0.17, 1.02, 1.17], [s * 0.3, 1.09, 1.16], [s * 0.42, 1.12, 1.05]], 0.038, 0.03, 3, 5), { color: SHELL, top: SHELL_TOP });
	}
	// The small claw, tucked in at the left.
	c.mass(tapered([[-0.5, 0.5, 0.45], [-0.78, 0.42, 0.7], [-0.62, 0.3, 0.98]], 0.12, 0.09, 5, 7), { color: SHELL, top: SHELL_TOP });
	c.mass(lumpy(new IcosahedronGeometry(0.16, 1), 0.05, 4), { color: SHELL, top: SHELL_TOP, at: [-0.56, 0.3, 1.06], scale: [0.9, 0.8, 1.2] });
	for (const s of [-1, 1]) c.detail(tapered([[-0.56 + s * 0.06, 0.32, 1.16], [-0.52 + s * 0.12, 0.32, 1.3], [-0.5 + s * 0.02, 0.31, 1.42]], 0.055, 0.008, 4, 5), { color: SHELL_TOP, top: TIP });
	return c.build('art:keelback:crab', 0.045);
}

/** The club of a claw: longer than its own body is high, so raised it stands over the boat. */
function claw(): Inked {
	const c = new Creature(23);
	c.mass(tapered([[0, 0, -0.06], [0.16, 0.08, 0.22], [0.12, 0, 0.5]], 0.15, 0.13, 5, 8), { color: SHELL, top: SHELL_TOP });
	c.detail(new TorusGeometry(0.135, 0.045, 5, 10), { color: JOINT, at: [0.12, 0, 0.48] });
	c.mass(lumpy(new IcosahedronGeometry(0.37, 2), 0.05, 6), { color: SHELL, top: SHELL_TOP, at: [0.08, 0.02, 0.8], scale: [0.95, 0.74, 1.05] });
	// The fixed finger, thick as a mallet, and the thumb that works against it.
	c.mass(tapered([[0.22, 0, 0.98], [0.3, 0, 1.28], [0.1, -0.01, 1.58]], 0.23, 0.03, 6, 8), { color: SHELL_TOP, top: TIP });
	c.mass(tapered([[-0.12, 0.02, 0.98], [-0.24, 0.04, 1.2], [-0.08, 0.02, 1.46]], 0.14, 0.02, 5, 7), { color: SHELL_TOP, top: TIP });
	for (let i = 0; i < 4; i++) c.detail(new ConeGeometry(0.04, 0.1, 4), { color: TIP, at: [0.1 - i * 0.012, 0, 1.1 + i * 0.1], rot: [0, 0, Math.PI / 2] });
	for (let i = 0; i < 6; i++) c.detail(new ConeGeometry(0.05, 0.14, 5), { color: JOINT, top: TIP, at: [0.02 + 0.07 * (i % 3), 0.27 - (i > 2 ? 0.02 : 0), 0.62 + 0.14 * i * 0.6], rot: [0.3, 0, 0.2 - (i % 3) * 0.2] });
	return c.build('art:keelback:claw', 0.045);
}

/** Three legs of the six: front and back of one side with the middle of the other. */
function legs(set: 0 | 1): BufferGeometry {
	const p = new Parts(40 + set);
	[0.32, -0.04, -0.4].forEach((z, i) => {
		const s = (i + set) % 2 ? 1 : -1;
		const splay = (1 - i) * 0.22;
		p.add(tapered([[s * 0.42, 0.42, z], [s * 0.82, 0.62, z + splay * 0.6], [s * 1.02, 0.36, z + splay], [s * 1.1, 0.0, z + splay * 1.3]], 0.11, 0.02, 8, 6), { color: SHELL, top: SHELL_TOP });
		p.add(new TorusGeometry(0.075, 0.03, 4, 8), { color: JOINT, at: [s * 0.86, 0.6, z + splay * 0.65], rot: [0, Math.PI / 2, s * 0.6] });
	});
	return p.build(`art:keelback:legs-${set}`).geometry;
}

function lamp(): BufferGeometry {
	const p = new Parts(50);
	p.add(new TorusGeometry(0.05, 0.014, 4, 8), { color: IRON, at: [0, -0.05, 0] });
	p.add(new ConeGeometry(0.15, 0.1, 6), { color: IRON, top: 0x6a6468, at: [0, -0.14, 0] });
	p.add(new CylinderGeometry(0.13, 0.13, 0.03, 6), { color: IRON, at: [0, -0.45, 0] });
	for (let i = 0; i < 6; i++) {
		const a = ((i + 0.5) / 6) * Math.PI * 2;
		p.add(new BoxGeometry(0.018, 0.26, 0.018), { color: IRON, at: [Math.cos(a) * 0.115, -0.31, Math.sin(a) * 0.115] });
	}
	return p.build('art:keelback:lamp').geometry;
}

/** The glass and the flame in it are drawn unlit, so only their shade matters: palest in the middle. */
function glass(): BufferGeometry {
	const p = new Parts(51);
	p.add(new CylinderGeometry(0.1, 0.1, 0.25, 6), { color: 0xffa94a, top: 0xffe6a0, tint: 0, at: [0, -0.31, 0] });
	return p.build('art:keelback:glass').geometry;
}

function plank(): BufferGeometry {
	const p = new Parts(52);
	p.add(new BoxGeometry(0.15, 0.035, 0.62), { color: STRAKE[1]!, top: STRAKE_TOP });
	p.add(new ConeGeometry(0.06, 0.2, 4), { color: STRAKE_TOP, at: [0.03, 0, 0.38], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3] });
	return p.build('art:keelback:plank').geometry;
}

/**
 * The keelback, the river's tank (#570): a hermit crab the size of a cart that wears a capsized
 * ferry boat, its lamp still lit on the stem. The boat is its armour, and goes to pieces with it.
 */
export function keelbackModel(): KeelbackModel {
	return { crab: crab(), legs: [legs(0), legs(1)], claw: claw(), hulls: [hull(0), hull(1), hull(2)], lamp: lamp(), glass: glass(), plank: plank() };
}

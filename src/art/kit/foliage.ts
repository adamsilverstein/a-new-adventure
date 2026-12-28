import { Rng } from '@core/rng';
import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { lumpy, type Parts, shape } from './parts';

/**
 * The growing things of the kit: trunks, leaf clumps, pine boughs, briars and
 * tufts. Shapes are unit-sized and shared (`shape`), then placed, stretched and
 * coloured per plant, because a forest room draws hundreds of them.
 *
 * Leaves are single-sided and face outwards, so they cost half of a closed
 * shape; the dark core behind them keeps a clump solid and gives it depth.
 */

type P3 = [number, number, number];

/** Collects loose triangles, each wound to face away from a point or along a direction. */
class Tris {
	private readonly out: number[] = [];

	/** One triangle whose front faces `out`. */
	add(a: Vector3, b: Vector3, c: Vector3, out: Vector3): this {
		const n = AB.subVectors(b, a).cross(AC.subVectors(c, a));
		const [p, q] = n.dot(out) < 0 ? [c, b] : [b, c];
		this.out.push(a.x, a.y, a.z, p.x, p.y, p.z, q.x, q.y, q.z);
		return this;
	}

	/**
	 * A leaf from `base` to `tip`, `width` across, folded along its midrib so its halves catch the light apart.
	 * `widest` is how far along it is broadest.
	 */
	leaf(base: Vector3, tip: Vector3, width: number, out: Vector3, fold = 0.2, widest = 0.42): this {
		const along = new Vector3().subVectors(tip, base);
		const side = new Vector3().crossVectors(along, out).normalize().multiplyScalar(width / 2);
		const mid = new Vector3().copy(base).addScaledVector(along, widest).addScaledVector(out, -fold * width);
		this.add(base, tip, new Vector3().copy(mid).add(side), out);
		return this.add(base, tip, new Vector3().copy(mid).sub(side), out);
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.out, 3));
		return g;
	}
}

const AB = new Vector3();
const AC = new Vector3();
const UP = new Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const VARIANTS = 4;

/** Leaves of a clump of radius about 1, laid like shingles with their tips out and down. None underneath, where nobody looks. */
function clumpLeaves(count: number, seed: number): BufferGeometry {
	const rng = new Rng(seed);
	const t = new Tris();
	const n = new Vector3();
	const down = new Vector3();
	// More leaves are smaller ones, so any count covers the clump.
	const size = Math.sqrt(22 / count);
	for (let i = 0; i < count; i++) {
		// A spiral from the crown to a little under the waist, so leaves space themselves evenly.
		const y = 0.96 - ((i + 0.5) / count) * 1.3;
		const a = i * 2.39996 + rng.next() * 0.5;
		const r = Math.sqrt(Math.max(0, 1 - y * y));
		n.set(Math.sin(a) * r, y, Math.cos(a) * r);
		down.set(Math.sin(a + rng.next() - 0.5), -0.75, Math.cos(a + rng.next() - 0.5));
		down.addScaledVector(n, 0.35 - down.dot(n)).normalize();
		const len = (0.62 + rng.next() * 0.24) * size;
		const base = n.clone().multiplyScalar(0.84).addScaledVector(down, -len * 0.4);
		t.leaf(base, base.clone().addScaledVector(down, len), (0.5 + rng.next() * 0.12) * size, n);
	}
	return t.build();
}

export interface ClumpLook {
	/** Radii along x, y and z. */
	size: P3;
	/** Shade in the gaps, then the leaves at the clump's foot and top. */
	core: number;
	low: number;
	high: number;
	leaves?: number;
}

/** A clump of layered leaves at a point: 20 triangles of dark core and 2 a leaf. */
export function addClump(p: Parts, at: P3, { size, core, low, high, leaves = 22 }: ClumpLook): void {
	const k = Math.floor(p.rng.next() * VARIANTS);
	const turn = p.rng.next() * TAU;
	p.add(shape(`foliage:core:${k}`, () => lumpy(new IcosahedronGeometry(0.84, 0), 0.12, 11 + k)), { color: core, top: low, at, scale: size, rot: [0, turn, 0] });
	p.add(shape(`foliage:leaves:${leaves}:${k}`, () => clumpLeaves(leaves, 41 + k)), { color: low, top: high, tint: 0.14, at, scale: size, rot: [0, turn, 0] });
}

const COLUMNS = 10;

/** A unit trunk: ridged bark twisting upwards, every other ridge running out into a root. Radius 1 at the waist, 1 tall, tapering to `top`. */
function trunkShape(seed: number, top: number, roots: number): BufferGeometry {
	const rng = new Rng(seed);
	const rows: [y: number, r: number, root: number][] = [
		[-0.02, 1.15, roots],
		[0.09, 1.08, roots * 0.28],
		[0.45, 0.9, 0],
		[1, top, 0],
	];
	const reach = Array.from({ length: COLUMNS }, (_, c) => (c % 2 ? 0 : 0.65 + rng.next() * 0.6));
	const lean = [rng.next() - 0.5, rng.next() - 0.5] as const;
	const ring = rows.map(([y, r, root], row) =>
		Array.from({ length: COLUMNS }, (_, c) => {
			const a = ((c + row * 0.35) / COLUMNS) * TAU;
			const ridge = c % 2 ? 0.76 : 1.08;
			const k = r * ridge + root * reach[c]!;
			const bend = Math.sin(y * Math.PI) * 0.5;
			return new Vector3(Math.sin(a) * k + lean[0] * bend, y, Math.cos(a) * k + lean[1] * bend);
		}),
	);
	const t = new Tris();
	const out = new Vector3();
	for (let row = 0; row < rows.length - 1; row++) {
		for (let c = 0; c < COLUMNS; c++) {
			const d = (c + 1) % COLUMNS;
			const [a, b, e, f] = [ring[row]![c]!, ring[row]![d]!, ring[row + 1]![c]!, ring[row + 1]![d]!];
			out.addVectors(a, b).setY(0);
			t.add(a, b, e, out).add(b, f, e, out);
		}
	}
	return t.build();
}

/** A bark's furrowed foot and the paler wood above it. */
export interface BarkLook {
	color: number;
	top: number;
}

const BARK: BarkLook = { color: PALETTE.barkDark, top: PALETTE.bark };

/** A trunk with roots, `r` across the waist and `h` tall. 60 triangles. */
export function addTrunk(p: Parts, x: number, z: number, r: number, h: number, { top = 0.62, roots = 1.3, bark = BARK }: { top?: number; roots?: number; bark?: BarkLook } = {}): void {
	const k = Math.floor(p.rng.next() * VARIANTS);
	const turn = p.rng.next() * TAU;
	p.add(
		shape(`foliage:trunk:${k}:${top}:${roots}`, () => trunkShape(61 + k, top, roots)),
		{ ...bark, tint: 0.14, at: [x, 0, z], scale: [r, h, r], rot: [0, turn, 0] },
	);
}

/** A bough or cane through `points`, three-sided, narrowing from `from` to `to`; a zero end is a point. 6 triangles a stretch, 3 to a point. */
export function limb(points: P3[], from: number, to: number): BufferGeometry {
	const at = points.map((v) => new Vector3(...v));
	const t = new Tris();
	const last = at.length - 1;
	const rings = at.map((v, i) => {
		const dir = new Vector3().subVectors(at[Math.min(last, i + 1)]!, at[Math.max(0, i - 1)]!).normalize();
		const side = new Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : UP).normalize();
		const over = new Vector3().crossVectors(side, dir);
		const r = from + (to - from) * (i / last);
		return [0, 1, 2].map((c) => {
			const a = (c / 3) * TAU;
			return v.clone().addScaledVector(side, Math.sin(a) * r).addScaledVector(over, Math.cos(a) * r);
		});
	});
	const out = new Vector3();
	for (let i = 0; i < last; i++) {
		for (let c = 0; c < 3; c++) {
			const d = (c + 1) % 3;
			const [a, b, e, f] = [rings[i]![c]!, rings[i]![d]!, rings[i + 1]![c]!, rings[i + 1]![d]!];
			out.addVectors(a, b).multiplyScalar(0.5).sub(at[i]!);
			t.add(a, b, e, out);
			if (i < last - 1 || to > 0) t.add(b, f, e, out);
		}
	}
	return t.build();
}

/** One tier of a pine, radius 1 and about 1 tall: boughs drooping from the trunk, ragged at the tips, over a dark skirt. */
function pineTier(boughs: number, seed: number): BufferGeometry {
	const rng = new Rng(seed);
	const t = new Tris();
	for (let i = 0; i < boughs; i++) {
		const a = ((i + (rng.next() - 0.5) * 0.35) / boughs) * TAU;
		const reach = 0.84 + rng.next() * 0.3;
		const spread = (TAU / boughs) * 0.6;
		const on = (r: number, y: number, turn = 0) => new Vector3(Math.sin(a + turn) * r, y, Math.cos(a + turn) * r);
		const root = on(0.06, 1);
		const spine = on(reach * 0.6, 0.46);
		const tip = on(reach, 0.02 + rng.next() * 0.1);
		const out = on(1, 1.2);
		for (const s of [-1, 1]) {
			// Each side of the bough ends in its own point, short of the tip: needles hanging in fingers.
			const wing = on(reach * 0.7, 0.14, s * spread);
			t.add(root, spine, wing, out).add(spine, tip, wing, out);
		}
	}
	return t.build();
}

/** Layered boughs round a pine's trunk from `from` to `height`. About 32 triangles a tier. */
export function addPineBoughs(p: Parts, x: number, z: number, radius: number, from: number, height: number, tiers: number, { shade, bough, tip, top }: PineRamp = PINE): void {
	const step = (height - from) / (tiers + 0.55);
	for (let i = 0; i < tiers; i++) {
		const up = i / Math.max(1, tiers - 1);
		const r = radius * (1 - up * 0.72);
		const boughs = 10 - Math.round(up * 4);
		const k = Math.floor(p.rng.next() * VARIANTS);
		const at: P3 = [x, from + i * step, z];
		const size: P3 = [r, step * 1.55, r];
		const rot: P3 = [(p.rng.next() - 0.5) * 0.1, p.rng.next() * TAU, (p.rng.next() - 0.5) * 0.1];
		p.add(shape(`foliage:pine:${boughs}:${k}`, () => pineTier(boughs, 83 + k)), { color: tip, top: i === tiers - 1 ? top : bough, tint: 0.14, at, scale: size, rot });
	}
	// The dark inside, seen between boughs.
	p.add(
		shape('foliage:pine:core', () => limbCone(7)),
		{ color: shade, top: PALETTE.leafDark, at: [x, from + step * 0.25, z], scale: [radius * 0.68, height - from - step * 0.3, radius * 0.68] },
	);
}

/** A pine's colours: the dark inside, the boughs, their pale tips and the shoot on top. */
export interface PineRamp {
	shade: number;
	bough: number;
	tip: number;
	top: number;
}

export const PINE: PineRamp = { shade: 0x1a3a1e, bough: 0x28522a, tip: 0x5a9242, top: PALETTE.leaf };

/** An open cone, radius 1 and 1 tall, base at 0. */
function limbCone(sides: number): BufferGeometry {
	const t = new Tris();
	const tip = new Vector3(0, 1, 0);
	for (let i = 0; i < sides; i++) {
		const a = new Vector3(Math.sin((i / sides) * TAU), 0, Math.cos((i / sides) * TAU));
		const b = new Vector3(Math.sin(((i + 1) / sides) * TAU), 0, Math.cos(((i + 1) / sides) * TAU));
		t.add(a, b, tip, new Vector3().addVectors(a, b));
	}
	return t.build();
}

/** A bare tree: the ridged trunk snapped off at the top, and crooked forked boughs. About 180 triangles. */
export function addBareTree(p: Parts, x: number, z: number, height: number, crown: number, bark: BarkLook = BARK): void {
	const h = height * 0.62;
	const r = 0.1 + crown * 0.08;
	addTrunk(p, x, z, r, h, { top: 0.38, roots: 1.3, bark });
	// Splinters where the top broke away.
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * TAU + p.rng.next();
		p.add(limb([[Math.sin(a) * r * 0.22, h - 0.12, Math.cos(a) * r * 0.22], [Math.sin(a) * r * 0.4, h + 0.18 + p.rng.next() * 0.3, Math.cos(a) * r * 0.4]], r * 0.34, 0), { ...bark, at: [x, 0, z] });
	}
	const boughs = 4 + Math.floor(p.rng.next() * 2);
	for (let i = 0; i < boughs; i++) {
		const a = (i / boughs) * TAU + p.rng.next() * 0.8;
		const len = crown * (0.75 + p.rng.next() * 0.45);
		const y = h * (0.5 + (i / boughs) * 0.45);
		const on = (k: number, up: number, turn = 0): P3 => [Math.sin(a + turn) * len * k, y + up * len, Math.cos(a + turn) * len * k];
		const elbow = on(0.45, 0.22);
		p.add(limb([on(0, 0), elbow, on(0.7, 0.62, 0.25), on(0.92, 0.95, 0.1)], r * 0.36, 0), { ...bark, tint: 0.12, at: [x, 0, z] });
		p.add(limb([elbow, on(0.85, 0.34, -0.35), on(1.0, 0.6, -0.5)], r * 0.2, 0), { ...bark, tint: 0.12, at: [x, 0, z] });
	}
}

/**
 * A leafy tree: ridged trunk, boughs reaching into the crown, and clumps of
 * leaves dark underneath and sunlit on top. `clumps` round the crown's waist,
 * one over them.
 */
export function addLeafyTree(p: Parts, x: number, z: number, height: number, crown: number, clumps: number, leaves: number, { ramp = SUMMER, bark = BARK }: { ramp?: LeafRamp; bark?: BarkLook } = {}): void {
	const trunkH = height * 0.5;
	const r = 0.12 + crown * 0.1;
	addTrunk(p, x, z, r, trunkH + crown * 0.3, { bark });
	const cy = trunkH + crown * 0.5;
	const start = p.rng.next() * TAU;
	const look = (k: number, high: number): Omit<ClumpLook, 'size'> & { size: P3 } => ({ size: [k, k * 0.8, k], core: ramp.shade, low: ramp.low, high, leaves });
	for (let i = 0; i < clumps; i++) {
		const a = start + ((i + (p.rng.next() - 0.5) * 0.4) / clumps) * TAU;
		const low = i % 2;
		const off = crown * (0.56 + p.rng.next() * 0.08);
		const y = cy + crown * (low ? -0.08 : 0.2) + p.rng.next() * crown * 0.12;
		const size = crown * (low ? 0.48 : 0.55) * (0.92 + p.rng.next() * 0.16);
		const at: P3 = [x + Math.sin(a) * off, y, z + Math.cos(a) * off];
		// Boughs show under the lower clumps; the rest are lost in the leaves.
		if (low) p.add(limb([[x, trunkH * 0.72, z], [x + Math.sin(a) * off * 0.5, trunkH * 0.95, z + Math.cos(a) * off * 0.5], at], r * 0.42, r * 0.16), bark);
		addClump(p, at, look(size, low ? ramp.leaf : ramp.sun));
	}
	addClump(p, [x + (p.rng.next() - 0.5) * crown * 0.3, cy + crown * 0.62, z + (p.rng.next() - 0.5) * crown * 0.3], { ...look(crown * 0.68, ramp.top), leaves: Math.round(leaves * 1.3) });
}

/** A crown's colours from its dark inside up to the leaves in full sun. */
export interface LeafRamp {
	shade: number;
	low: number;
	leaf: number;
	sun: number;
	top: number;
}

const CROWN_SHADE = 0x234a22;
/** The green most trees wear. */
export const SUMMER: LeafRamp = { shade: CROWN_SHADE, low: PALETTE.leafDark, leaf: PALETTE.leaf, sun: 0x74aa42, top: PALETTE.leafLight };

/** A bush filling a radius and a height from the ground: one leafy clump sunk a little into it. */
export function addBush(p: Parts, x: number, z: number, [rx, h, rz]: P3, high: number, leaves = 18, { shade, low }: Pick<LeafRamp, 'shade' | 'low'> = SUMMER): void {
	addClump(p, [x, h * 0.42, z], { size: [rx, h * 0.6, rz], core: shade, low, high, leaves });
}

/** Burnt brush: black twigs forking out of a low heap of ash. */
export function addBurntBrush(p: Parts, x: number, z: number, r: number, h: number, twigs = 8): void {
	p.add(shape('foliage:ash-heap', () => lumpy(new IcosahedronGeometry(0.9, 0), 0.3, 5)), { color: 0x2a2420, top: 0x7c766e, tint: 0.15, keep: true, at: [x, 0.0, z], scale: [r * 0.55, 0.07, r * 0.5], rot: [0, p.rng.next() * TAU, 0] });
	for (let i = 0; i < twigs; i++) {
		const a = (i / twigs) * TAU + p.rng.next() * 0.7;
		const out = r * (0.55 + p.rng.next() * 0.45);
		const up = h * (0.65 + p.rng.next() * 0.35);
		const on = (k: number, y: number, turn = 0): P3 => [Math.sin(a + turn) * out * k, y, Math.cos(a + turn) * out * k];
		const fork = on(0.55, up * 0.55);
		p.add(limb([on(0.12, 0), fork, on(0.8, up, 0.3)], 0.035 + r * 0.03, 0), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12, at: [x, 0, z] });
		p.add(limb([fork, on(1, up * 0.72, -0.35)], 0.02 + r * 0.015, 0), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12, at: [x, 0, z] });
	}
}

/** Leaves and thorns set along one arching cane, unit radius: the cane leaves the ground at the centre and noses back down at 1. */
function caneShape(seed: number): { cane: BufferGeometry; thorns: BufferGeometry; leaves: BufferGeometry } {
	const rng = new Rng(seed);
	const bow = (rng.next() - 0.5) * 0.5;
	const top = 0.8 + rng.next() * 0.2;
	const on = (k: number): Vector3 => new Vector3(Math.sin(k * Math.PI) * bow, Math.sin(Math.min(1, k * 0.86 + 0.02) * Math.PI) * top, k);
	const cane = limb([0, 0.25, 0.5, 0.75, 1].map((k) => on(k).toArray() as P3), 0.075, 0.028);
	const thorns = new Tris();
	const leaves = new Tris();
	for (let i = 0; i < 5; i++) {
		const k = 0.22 + i * 0.16;
		const at = on(k);
		const along = on(k + 0.04).sub(at).normalize();
		const side = new Vector3(i % 2 ? 1 : -1, 0.55, 0).normalize();
		// A hooked thorn: two faces, leaning back down the cane.
		const tip = at.clone().addScaledVector(side, 0.3).addScaledVector(along, -0.1);
		const a = at.clone().addScaledVector(along, 0.075);
		const b = at.clone().addScaledVector(along, -0.075);
		const ridge = at.clone().addScaledVector(UP, 0.1);
		thorns.add(a, ridge, tip, along).add(b, ridge, tip, along.clone().negate());
		// Now and then a leaf on the other side.
		const flat = new Vector3(-side.x, 0.25, 0.35).normalize();
		const base = at.clone().addScaledVector(flat, 0.03);
		if (i % 2 === 0) leaves.leaf(base, base.clone().addScaledVector(flat, 0.28 + rng.next() * 0.1), 0.2, UP, 0.18);
	}
	return { cane, thorns: thorns.build(), leaves: leaves.build() };
}

/** Thorny canes arching from one root, tangled over a dark heart, with berries. `r` is the reach, `h` the height. */
export function addBriar(p: Parts, r: number, h: number, canes: number): void {
	addClump(p, [0, h * 0.4, 0], { size: [r * 0.74, h * 0.54, r * 0.72], core: BRIAR_SHADE, low: PALETTE.leafDark, high: PALETTE.bramble, leaves: 28 });
	for (let i = 0; i < canes; i++) {
		const k = Math.floor(p.rng.next() * VARIANTS);
		const part = (name: 'cane' | 'thorns' | 'leaves') => shape(`foliage:briar:${name}:${k}`, () => caneShape(107 + k)[name]);
		const rot: P3 = [0, ((i + (p.rng.next() - 0.5) * 0.5) / canes) * TAU, 0];
		const reach = r * (0.88 + p.rng.next() * 0.16);
		const scale: P3 = [reach, h * (0.82 + p.rng.next() * 0.3), reach];
		p.add(part('cane'), { color: 0xa86a4a, top: 0xf0c090, tint: 0.12, rot, scale });
		// Red points on pale canes: what reads as thorns in the shade of a wood (#665).
		p.add(part('thorns'), { color: 0xe0301c, top: 0xff7048, rot, scale });
		p.add(part('leaves'), { color: PALETTE.bramble, top: 0x7c8a38, tint: 0.16, rot, scale });
	}
	for (let i = 0; i < 3; i++) {
		const a = p.rng.next() * TAU;
		const berry = shape('foliage:berry', () => new OctahedronGeometry(1, 0));
		for (const [dx, dy] of [[0, 0], [0.06, 0.035]] as const) {
			p.add(berry, { color: 0x9a2f30, top: PALETTE.mushroom, at: [Math.sin(a) * r * 0.6 + dx, h * 0.72 + dy + i * 0.03, Math.cos(a) * r * 0.6], scale: [0.045, 0.045, 0.045] });
		}
	}
}

const BRIAR_SHADE = 0x26361c;

/** A tuft of grass: blades bending outwards from one root, 3 triangles each. Draw double-sided. */
export function tuftShape(blades: number, seed: number): BufferGeometry {
	const rng = new Rng(seed);
	const t = new Tris();
	for (let i = 0; i < blades; i++) {
		const a = (i / blades) * TAU + rng.next() * 0.8;
		const h = 0.24 + rng.next() * 0.2;
		const lean = 0.08 + rng.next() * 0.12;
		const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
		const side = new Vector3(dir.z, 0, -dir.x).multiplyScalar(0.032);
		const root = dir.clone().multiplyScalar(0.03);
		const bend = dir.clone().multiplyScalar(0.03 + lean * 0.4).setY(h * 0.6);
		const tip = dir.clone().multiplyScalar(0.03 + lean * 1.3).setY(h);
		const out = dir.clone().setY(0.6);
		const [l, r] = [root.clone().sub(side), root.clone().add(side)];
		const [bl, br] = [bend.clone().addScaledVector(side, -0.8), bend.clone().addScaledVector(side, 0.8)];
		t.add(l, r, bl, out).add(r, br, bl, out).add(bl, br, tip, out);
	}
	return t.build();
}

/** A fern: fronds arching out of a crown, toothed at the edges, 6 triangles each. Draw double-sided. */
export function fernShape(fronds: number, seed: number): BufferGeometry {
	const rng = new Rng(seed);
	const t = new Tris();
	for (let i = 0; i < fronds; i++) {
		const a = ((i + (rng.next() - 0.5) * 0.4) / fronds) * TAU;
		const len = 0.34 + rng.next() * 0.12;
		const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
		const side = new Vector3(dir.z, 0, -dir.x);
		const on = (k: number, s = 0) => dir.clone().multiplyScalar(k * len).addScaledVector(side, s * len).setY(0.02 + Math.sin(Math.min(1, k + 0.12) * 2.5) * 0.2 - Math.abs(s) * 0.12);
		for (const s of [-1, 1]) {
			t.add(on(0), on(0.5), on(0.38, s * 0.26), UP);
			t.add(on(0.3), on(0.78), on(0.66, s * 0.2), UP);
			t.add(on(0.6), on(1.05), on(0.88, s * 0.12), UP);
		}
	}
	return t.build();
}

/** A fallen leaf, pointed and curled along its midrib. Draw double-sided. */
export function fallenLeafShape(): BufferGeometry {
	const t = new Tris();
	t.leaf(new Vector3(-0.11, 0.012, 0), new Vector3(0.11, 0.03, 0), 0.13, UP, -0.22);
	// Its stalk.
	return t.add(new Vector3(-0.1, 0.014, 0.008), new Vector3(-0.1, 0.014, -0.008), new Vector3(-0.17, 0.02, 0.012), UP).build();
}

/** Petals in a ring, tilted up. Draw double-sided. */
export function petalShape(petals: number): BufferGeometry {
	const t = new Tris();
	for (let i = 0; i < petals; i++) {
		const on = (r: number, y: number, turn: number) => new Vector3(Math.sin(((i + turn) / petals) * TAU) * r, y, Math.cos(((i + turn) / petals) * TAU) * r);
		t.add(on(0.012, 0, 0), on(0.085, 0.025, -0.32), on(0.085, 0.025, 0.32), UP);
	}
	return t.build();
}

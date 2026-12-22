import type { Rng } from '@core/rng';
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import { PALETTE } from '../palette';
import type { Parts } from './parts';

/**
 * Cut stone: a block with planes sliced off it, the way rock breaks, then its sharp edges chipped.
 * Every piece of stone in the kit is one of these, with moss, lichen and cracks laid on its faces.
 */

type V3 = [number, number, number];

interface Plane {
	n: Vector3;
	d: number;
}

interface Facet extends Plane {
	points: Vector3[];
	/** A chipped edge, drawn paler than the face it was knocked off. */
	worn: boolean;
}

const EPS = 1e-4;

/** A geometry from loose triangles, nine numbers each. */
export function soup(points: number[]): BufferGeometry {
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(points, 3));
	return geo;
}

export class Stone {
	facets: Facet[] = [];

	constructor(min: V3, max: V3) {
		const [x0, y0, z0] = min;
		const [x1, y1, z1] = max;
		const face = (n: V3, d: number, ...points: V3[]) => this.facets.push({ n: new Vector3(...n), d, points: points.map((p) => new Vector3(...p)), worn: false });
		face([1, 0, 0], x1, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
		face([-1, 0, 0], -x0, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
		face([0, 1, 0], y1, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
		face([0, -1, 0], -y0, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
		face([0, 0, 1], z1, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
		face([0, 0, -1], -z0, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
	}

	/** Slice off everything past the plane `normal . p = d`. */
	cut(normal: Vector3, d: number, worn = false): this {
		const n = normal.clone().normalize();
		const rim: Vector3[] = [];
		const kept: Facet[] = [];
		const onRim = (p: Vector3) => {
			if (!rim.some((q) => q.distanceToSquared(p) < EPS * EPS)) rim.push(p);
		};
		let missed = true;
		for (const f of this.facets) {
			const past = f.points.map((p) => n.x * p.x + n.y * p.y + n.z * p.z - d);
			const furthest = Math.max(...past);
			// Most faces lie wholly on the near side, and stay as they are.
			if (furthest < -EPS) {
				kept.push(f);
				continue;
			}
			if (furthest > EPS) missed = false;
			const out: Vector3[] = [];
			for (let i = 0; i < f.points.length; i++) {
				const j = (i + 1) % f.points.length;
				const a = f.points[i]!;
				const da = past[i]!;
				const db = past[j]!;
				if (da <= EPS) out.push(a);
				if (Math.abs(da) <= EPS) onRim(a);
				if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
					const p = a.clone().lerp(f.points[j]!, da / (da - db));
					out.push(p);
					onRim(p);
				}
			}
			if (out.length >= 3) kept.push({ n: f.n, d: f.d, worn: f.worn, points: out });
		}
		if (missed) return this;
		if (rim.length < 3 || kept.length < 3) return this;
		this.facets = kept;
		// Wind the new face round its normal.
		const centre = rim.reduce((c, p) => c.add(p), new Vector3()).divideScalar(rim.length);
		const u = rim[0]!.clone().sub(centre).normalize();
		const v = n.clone().cross(u);
		const [cu, cv] = [centre.dot(u), centre.dot(v)];
		const angle = (p: Vector3) => Math.atan2(p.dot(v) - cv, p.dot(u) - cu);
		this.facets.push({ n, d, worn, points: rim.map((p) => [angle(p), p] as const).sort((a, b) => a[0] - b[0]).map(([, p]) => p) });
		return this;
	}

	/** Knock the sharp edges off, about `depth` deep: `share` of them, the ones out of sight underneath left alone. */
	chip(rng: Rng, depth: number, share = 1): this {
		if (share <= 0) {
			// Nothing to find, but draw the same three numbers an edge, so what follows doesn't change.
			const edges = this.facets.reduce((n, f) => n + f.points.length, 0) / 2;
			for (let i = 0; i < edges * 3; i++) rng.next();
			return this;
		}
		const edges = new Map<string, { a: Vector3; b: Vector3; faces: Facet[] }>();
		const key = (p: Vector3) => `${Math.round(p.x * 2000)},${Math.round(p.y * 2000)},${Math.round(p.z * 2000)}`;
		for (const f of this.facets) {
			f.points.forEach((a, i) => {
				const b = f.points[(i + 1) % f.points.length]!;
				const id = [key(a), key(b)].sort().join('|');
				const e = edges.get(id);
				if (e) e.faces.push(f);
				else edges.set(id, { a, b, faces: [f] });
			});
		}
		for (const { a, b, faces } of edges.values()) {
			const roll = rng.next();
			const lean = 0.35 + rng.next() * 0.3;
			const deep = 0.5 + rng.next();
			const [f, g] = faces;
			if (!f || !g || roll > share || f.n.y < -0.5 || g.n.y < -0.5 || f.n.dot(g.n) > 0.93) continue;
			const n = f.n.clone().lerp(g.n, lean).normalize();
			this.cut(n, n.dot(a.clone().add(b).multiplyScalar(0.5)) - depth * deep, true);
		}
		return this;
	}

	/** Height of the stone's top over (x, z). Falls away steeply past its sides. */
	topAt(x: number, z: number): number {
		let y = Infinity;
		for (const { n, d } of this.facets) if (n.y > 0.02) y = Math.min(y, (d - n.x * x - n.z * z) / n.y);
		return y;
	}
}

export interface Hewn {
	w: number;
	d: number;
	h: number;
	/** Faces round the stone. */
	sides?: number;
	/** 0 is an oval plan, 1 fills the footprint's corners. */
	square?: number;
	/** How far the sides lean in. */
	taper?: number;
	/** Slanting faces between the sides and the top. */
	shoulders?: number;
	/** How much of the stone the shoulders leave: lower cuts deeper. */
	shoulder?: number;
	/** How far the top tilts. */
	slant?: number;
	/** Edge wear, as a fraction of the stone's size, and the share of edges that have it. */
	chip?: number;
	chips?: number;
}

/** A weathered stone standing on the floor, about w x h x d. */
export function hewn(rng: Rng, { w, d, h, sides = 7, square = 0.35, taper = 0.16, shoulders = 4, shoulder = 0.8, slant = 0.16, chip = 0.05, chips = 0.75 }: Hewn): Stone {
	// The block it starts from is a little short of the footprint, so neighbours never share a face's plane.
	const near = () => 0.95 + rng.next() * 0.05;
	const s = new Stone([(-w / 2) * near(), -Math.min(0.05, h * 0.1), (-d / 2) * near()], [(w / 2) * near(), h, (d / 2) * near()]);
	const reach = (a: number) => {
		const x = (Math.abs(Math.sin(a)) * w) / 2;
		const z = (Math.abs(Math.cos(a)) * d) / 2;
		return Math.hypot(x, z) * (1 - square) + (x + z) * square;
	};
	const turn = rng.next() * Math.PI * 2;
	for (let i = 0; i < sides; i++) {
		const a = turn + ((i + (rng.next() - 0.5) * 0.6) / sides) * Math.PI * 2;
		const lean = taper * (0.2 + rng.next() * 1.6);
		s.cut(new Vector3(Math.sin(a) * Math.cos(lean), Math.sin(lean), Math.cos(a) * Math.cos(lean)), reach(a) * (0.86 + rng.next() * 0.14) * Math.cos(lean) + h * 0.3 * Math.sin(lean));
	}
	const top = new Vector3((rng.next() - 0.5) * slant * 2, 1, (rng.next() - 0.5) * slant * 2).normalize();
	s.cut(top, top.y * h * 0.95);
	for (let i = 0; i < shoulders; i++) {
		const a = turn + 0.4 + ((i + (rng.next() - 0.5) * 0.7) / shoulders) * Math.PI * 2;
		const up = 0.6 + rng.next() * 0.4;
		s.cut(new Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)), (reach(a) * Math.cos(up) + h * Math.sin(up)) * shoulder * (0.92 + rng.next() * 0.16));
	}
	return s.chip(rng, Math.min(w, d, h * 1.5) * chip, chips);
}

export interface StoneColours {
	color: number;
	top?: number;
	/** Where the stone stands, and its heading. */
	at?: V3;
	rot?: V3;
	/** Brightness jitter between faces. */
	tint?: number;
}

const LOW = new Color();
const HIGH = new Color();
const MIXED = new Color();

/** Draw a stone: one flat tone per face, chipped edges paler, the underside left out. */
export function addStone(p: Parts, stone: Stone, { color, top = color, at, rot, tint = 0.1 }: StoneColours, hidden?: (n: Vector3) => boolean): void {
	let y0 = Infinity;
	let y1 = -Infinity;
	for (const f of stone.facets) {
		for (const v of f.points) {
			y0 = Math.min(y0, v.y);
			y1 = Math.max(y1, v.y);
		}
	}
	LOW.setHex(color);
	HIGH.setHex(top);
	for (const { n, points, worn } of stone.facets) {
		if (n.y < -0.9 || hidden?.(n)) continue;
		const k = (1 + (p.rng.next() * 2 - 1) * tint) * (worn ? 1.16 : 1);
		const tone = (y: number) => {
			MIXED.copy(LOW).lerp(HIGH, (y - y0) / (y1 - y0)).multiplyScalar(k);
			return MIXED.setRGB(Math.min(1, MIXED.r), Math.min(1, MIXED.g), Math.min(1, MIXED.b)).getHex();
		};
		const tris: number[] = [];
		for (let i = 1; i < points.length - 1; i++) for (const v of [points[0]!, points[i]!, points[i + 1]!]) tris.push(v.x, v.y, v.z);
		const ys = points.map((v) => v.y);
		p.add(soup(tris), { color: tone(Math.min(...ys)), top: tone(Math.max(...ys)), tint: 0, at, rot });
	}
}

/** How far a mark painted on a face stands off it, metres. */
const MARK = 0.008;

/** The broad upright faces, widest first, those towards the camera (+z) preferred. */
function panels(stone: Stone): { f: Facet; centre: Vector3; size: number }[] {
	const out = [];
	for (const f of stone.facets) {
		if (f.worn || Math.abs(f.n.y) > 0.75) continue;
		const centre = f.points.reduce((c, v) => c.add(v), new Vector3()).divideScalar(f.points.length);
		const size = Math.min(...f.points.map((v) => v.distanceTo(centre)));
		out.push({ f, centre, size: size * (f.n.z > 0 ? 1 : 0.25) });
	}
	return out.sort((a, b) => b.size - a.size);
}

const inside = (f: Facet, q: Vector3): boolean =>
	f.points.every((a, i) => {
		const b = f.points[(i + 1) % f.points.length]!;
		return b.clone().sub(a).cross(q.clone().sub(a)).dot(f.n) > 0;
	});

/** Cracks running down the stone's broadest faces from their top edges, forking once. */
export function addCracks(p: Parts, stone: Stone, count: number, { at, rot, color = 0x2c2824, width = 0.022 }: { at?: V3; rot?: V3; color?: number; width?: number } = {}): void {
	for (const { f, centre } of panels(stone).slice(0, count)) {
		const near = Math.min(...f.points.map((v) => v.distanceTo(centre)));
		const across = new Vector3(0, 1, 0).cross(f.n).normalize();
		const up = f.n.clone().cross(across);
		const high = Math.max(...f.points.map((v) => v.clone().sub(centre).dot(up)));
		const low = Math.min(...f.points.map((v) => v.clone().sub(centre).dot(up)));
		const tris: number[] = [];
		const run = (x: number, y: number, drift: number, wide: number, steps: number) => {
			const step = Math.min(0.32, (high - low) * 0.2);
			const path: [number, number][] = [[x, y]];
			for (let i = 0; i < steps; i++) path.push([(x += (drift + (i % 2 ? 0.55 : -0.55) + (p.rng.next() - 0.5) * 0.4) * step * 0.7), (y -= step * (0.7 + p.rng.next() * 0.5))]);
			const spot = ([px, py]: [number, number], o: number) => centre.clone().addScaledVector(across, px + o).addScaledVector(up, py).addScaledVector(f.n, MARK);
			for (let i = 0; i < path.length - 1; i++) {
				const ra = (wide * (1 - i / steps)) / 2;
				const rb = (wide * (1 - (i + 1) / steps)) / 2;
				const quad = [spot(path[i]!, -ra), spot(path[i + 1]!, -rb), spot(path[i + 1]!, rb), spot(path[i]!, ra)] as const;
				// A crack stops at the face's edge.
				if (!quad.every((q) => inside(f, q))) return path[i]!;
				for (const v of rb > 0 ? [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]] : [quad[0], quad[1], quad[3]]) tris.push(v.x, v.y, v.z);
			}
			return path[2]!;
		};
		// Start as near the top edge as the face's outline allows.
		const x = (p.rng.next() - 0.5) * near;
		let y = high * 0.97;
		while (y > 0 && !inside(f, centre.clone().addScaledVector(across, Math.abs(x) + width).addScaledVector(up, y))) y -= (high - low) * 0.04;
		const fork = run(x, y - 0.01, 0, width, 6);
		run(fork[0], fork[1], p.rng.next() < 0.5 ? 1.3 : -1.3, width * 0.6, 2);
		if (tris.length) p.add(soup(tris), { color, tint: 0, at, rot });
	}
}

/** Pale blots of lichen in twos and threes, on the faces that catch the light. `clear` keeps them off a front that carries carving. */
export function addLichen(p: Parts, stone: Stone, count: number, size: number, { at, rot, color = 0xaeab84, clear = false }: { at?: V3; rot?: V3; color?: number; clear?: boolean } = {}): void {
	const faces = stone.facets.filter((f) => !f.worn && f.n.y > -0.2 && f.n.y < 0.97 && f.n.z > -0.3 && !(clear && f.n.z > 0.9));
	let f = faces[0]!;
	const centre = new Vector3();
	for (let i = 0; i < count && faces.length; i++) {
		const lead = i % 3 === 0;
		if (lead) {
			f = faces[Math.floor(p.rng.next() * faces.length)]!;
			f.points.reduce((c, v) => c.add(v), centre.set(0, 0, 0)).divideScalar(f.points.length);
			centre.lerp(f.points[Math.floor(p.rng.next() * f.points.length)]!, 0.2 + p.rng.next() * 0.3);
		}
		const u = new Vector3(0.3, 1, 0.2).cross(f.n).normalize();
		const v = f.n.clone().cross(u);
		if (!lead) centre.addScaledVector(u, (p.rng.next() - 0.5) * size * 3).addScaledVector(v, (p.rng.next() < 0.5 ? -1 : 1) * size * 1.5);
		if (!inside(f, centre)) continue;
		const spokes = 6;
		const rim: Vector3[] = [];
		for (let k = 0; k < spokes; k++) {
			const a = (k / spokes) * Math.PI * 2;
			let r = size * (lead ? 1 : 0.55) * (0.6 + p.rng.next() * 0.55);
			const spot = () => centre.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
			for (let t = 0; t < 4 && !inside(f, spot()); t++) r *= 0.6;
			rim.push(spot().addScaledVector(f.n, MARK));
		}
		const middle = centre.clone().addScaledVector(f.n, MARK * 1.5);
		const tris: number[] = [];
		rim.forEach((a, k) => {
			for (const q of [middle, a, rim[(k + 1) % spokes]!]) tris.push(q.x, q.y, q.z);
		});
		p.add(soup(tris), { color, tint: 0.05, at, rot });
	}
}

export interface Drape {
	x: number;
	z: number;
	/** Half extents of the patch. */
	rx: number;
	rz: number;
	thick?: number;
	/** How far down the sides it may hang below its middle. */
	drop?: number;
	color?: number;
	top?: number;
	at?: V3;
	rot?: V3;
	spokes?: number;
}

/**
 * A cushion of moss lying over a surface and hanging down its edges: `height` gives the surface at
 * (x, z). Its rim is ragged and tucked in, so it reads as growing there and not laid on.
 */
export function addMoss(p: Parts, height: (x: number, z: number) => number, { x, z, rx, rz, thick = 0.035, drop = 0.15, color = 0x4e7a2c, top = 0x86ac46, at, rot, spokes = 11 }: Drape): void {
	const crown = height(x, z);
	const rings: V3[][] = [[], [], []];
	for (let k = 0; k < spokes; k++) {
		const a = ((k + (p.rng.next() - 0.5) * 0.5) / spokes) * Math.PI * 2;
		let r = 0.62 + p.rng.next() * 0.5;
		const spot = (f: number, lift: number): V3 => {
			const px = x + Math.cos(a) * rx * r * f;
			const pz = z - Math.sin(a) * rz * r * f;
			return [px, height(px, pz) + lift, pz];
		};
		for (let t = 0; t < 12 && spot(1, 0)[1] < crown - drop; t++) r *= 0.9;
		rings[0]!.push(spot(1, -0.012));
		rings[1]!.push(spot(0.88, thick * (0.7 + p.rng.next() * 0.5)));
		rings[2]!.push(spot(0.48, thick * (1 + p.rng.next() * 0.7)));
	}
	const middle: V3 = [x, crown + thick * 1.4, z];
	const tris: number[] = [];
	for (let k = 0; k < spokes; k++) {
		const j = (k + 1) % spokes;
		for (const [outer, inner] of [[rings[0]!, rings[1]!], [rings[1]!, rings[2]!]] as const) tris.push(...outer[k]!, ...outer[j]!, ...inner[j]!, ...outer[k]!, ...inner[j]!, ...inner[k]!);
		tris.push(...rings[2]![k]!, ...rings[2]![j]!, ...middle);
	}
	p.add(soup(tris), { color, top, tint: 0.09, at, rot });
}

/** Moss over the top of a stone. */
export function addMossCap(p: Parts, stone: Stone, o: Partial<Drape> & { rx: number; rz: number }): void {
	addMoss(p, (x, z) => stone.topAt(x, z), { x: 0, z: 0, ...o });
}

/** A few blades of grass, for the foot of a stone or a stump. */
export function addTuft(p: Parts, x: number, z: number, h: number, blades = 4, color: number = PALETTE.leafDark, top: number = PALETTE.meadow, y = 0): void {
	const turn = p.rng.next() * Math.PI * 2;
	for (let i = 0; i < blades; i++) {
		const a = turn + (i / blades) * Math.PI * 2;
		const tall = h * (0.65 + p.rng.next() * 0.5);
		const out = tall * (0.2 + p.rng.next() * 0.3);
		const w = Math.min(0.03, h * 0.12);
		const dx = Math.sin(a);
		const dz = Math.cos(a);
		// Three-sided, bent once on the way up.
		const base: V3[] = [0, 1, 2].map((k) => [dx * 0.02 + Math.sin(a + (k / 3) * Math.PI * 2) * w, 0, dz * 0.02 + Math.cos(a + (k / 3) * Math.PI * 2) * w]);
		const bend: V3[] = base.map(([bx, , bz]) => [bx * 0.75 + dx * out * 0.35, tall * 0.6, bz * 0.75 + dz * out * 0.35]);
		const tip: V3 = [dx * out, tall, dz * out];
		const tris: number[] = [];
		for (let k = 0; k < 3; k++) {
			const j = (k + 1) % 3;
			tris.push(...base[k]!, ...base[j]!, ...bend[j]!, ...base[k]!, ...bend[j]!, ...bend[k]!, ...bend[k]!, ...bend[j]!, ...tip);
		}
		p.add(soup(tris), { color, top, at: [x, y, z] });
	}
}

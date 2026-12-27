import { BufferAttribute, BufferGeometry, CatmullRomCurve3, LatheGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { Parts, type PartOptions } from '../kit/parts';

export type Point = [number, number, number];

/**
 * three's curve, to the last bit, with each span's cubic worked out once instead of at every
 * sample. A tube takes over 200 samples, and one creature has dozens of tubes.
 */
class Spline extends CatmullRomCurve3 {
	/** 12 numbers a span: c0 to c3 for x, then y, then z. */
	private readonly cubics: Float64Array;

	constructor(points: Vector3[]) {
		super(points);
		const spans = points.length - 1;
		this.cubics = new Float64Array(spans * 12);
		for (let i = 0; i < spans; i++) {
			const p1 = points[i]!;
			const p2 = points[i + 1]!;
			const p0 = points[i - 1] ?? p1.clone().sub(p2).add(p1);
			const p3 = points[i + 2] ?? p2.clone().sub(p1).add(p2);
			let d0 = Math.pow(p0.distanceToSquared(p1), 0.25);
			let d1 = Math.pow(p1.distanceToSquared(p2), 0.25);
			let d2 = Math.pow(p2.distanceToSquared(p3), 0.25);
			if (d1 < 1e-4) d1 = 1;
			if (d0 < 1e-4) d0 = d1;
			if (d2 < 1e-4) d2 = d1;
			this.cubic(i * 12, p0.x, p1.x, p2.x, p3.x, d0, d1, d2);
			this.cubic(i * 12 + 4, p0.y, p1.y, p2.y, p3.y, d0, d1, d2);
			this.cubic(i * 12 + 8, p0.z, p1.z, p2.z, p3.z, d0, d1, d2);
		}
	}

	private cubic(at: number, a: number, b: number, c: number, d: number, d0: number, d1: number, d2: number): void {
		const t0 = ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1) * d1;
		const t1 = ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2) * d1;
		this.cubics[at] = b;
		this.cubics[at + 1] = t0;
		this.cubics[at + 2] = -3 * b + 3 * c - 2 * t0 - t1;
		this.cubics[at + 3] = 2 * b - 2 * c + t0 + t1;
	}

	override getPoint(t: number, target = new Vector3()): Vector3 {
		const spans = this.points.length - 1;
		const at = spans * t;
		const span = Math.min(Math.floor(at), spans - 1);
		const w = at - span;
		const w2 = w * w;
		const w3 = w2 * w;
		const c = this.cubics;
		const i = span * 12;
		target.x = c[i]! + c[i + 1]! * w + c[i + 2]! * w2 + c[i + 3]! * w3;
		target.y = c[i + 4]! + c[i + 5]! * w + c[i + 6]! * w2 + c[i + 7]! * w3;
		target.z = c[i + 8]! + c[i + 9]! * w + c[i + 10]! * w2 + c[i + 11]! * w3;
		return target;
	}
}

/** A tube through `points` whose radius runs from `from` to `to`: horns, claws, limbs and tails. Open at both ends. */
export function tapered(points: Point[], from: number, to: number, segments = 6, sides = 6): BufferGeometry {
	const curve = new Spline(points.map((p) => new Vector3(...p)));
	const geo = new TubeGeometry(curve, segments, 1, sides);
	const pos = geo.getAttribute('position');
	const centre = new Vector3();
	const v = new Vector3();
	for (let ring = 0; ring <= segments; ring++) {
		const t = ring / segments;
		curve.getPointAt(t, centre);
		const r = from + (to - from) * t;
		for (let i = ring * (sides + 1); i < (ring + 1) * (sides + 1); i++) {
			v.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(r).add(centre);
			pos.setXYZ(i, v.x, v.y, v.z);
		}
	}
	return geo;
}

/**
 * Cloth hanging in folds: a lathe of [radius, y] points, bottom to top, whose folds are deepest at
 * the hem and gone at the top. `tatter` lifts every other hem point, for a ragged edge.
 */
export function folded(profile: [number, number][], folds: number, depth: number, tatter = 0): BufferGeometry {
	const segments = folds * 4;
	const rows = profile.length;
	const geo = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
	const pos = geo.getAttribute('position');
	for (let i = 0; i < pos.count; i++) {
		// The last column is the first again, so the seam stays shut.
		const column = Math.floor(i / rows) % segments;
		const down = 1 - (i % rows) / (rows - 1);
		const k = 1 + Math.cos((column / 4) * Math.PI * 2) * depth * down;
		const lift = i % rows === 0 && column % 2 === 1 ? tatter : 0;
		pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) + lift, pos.getZ(i) * k);
	}
	return geo;
}

/**
 * A plain bell round `folded` cloth of the same profile, its hem closed to a point `tuck` higher:
 * what the outline follows. From above, the rim shows on that underside, so keep the hem clear of
 * the ground, and tuck it up where the line shouldn't cross what hangs below.
 */
export function bell(profile: [number, number][], depth: number, tuck = 0): BufferGeometry {
	const wide = profile.map(([r, y], i) => new Vector2(r * (1 + depth * (1 - i / (profile.length - 1))), y));
	return new LatheGeometry([new Vector2(0, profile[0]![1] + tuck), ...wide, new Vector2(0, profile.at(-1)![1])], 18);
}

/**
 * `source`'s positions with those that round to the same millimetre made one, indexed. As three's
 * `mergeVertices`, which spells every vertex out as a string to compare it.
 */
function weld(source: BufferGeometry): BufferGeometry {
	const pos = source.getAttribute('position').array;
	const count = pos.length / 3;
	let size = 64;
	while (size < count * 2) size *= 2;
	/** Open-addressed: 1 + the vertex in each slot, 0 when free. */
	const slots = new Int32Array(size);
	const cells = new Int32Array(count * 3);
	const out = new Float32Array(count * 3);
	const index = new Uint32Array(count);
	let used = 0;
	for (let i = 0; i < count; i++) {
		const x = Math.trunc(pos[i * 3]! * 1000 + 0.5);
		const y = Math.trunc(pos[i * 3 + 1]! * 1000 + 0.5);
		const z = Math.trunc(pos[i * 3 + 2]! * 1000 + 0.5);
		let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
		h = (h ^ (h >>> 15)) & (size - 1);
		let v = slots[h]! - 1;
		while (v >= 0 && (cells[v * 3] !== x || cells[v * 3 + 1] !== y || cells[v * 3 + 2] !== z)) {
			h = (h + 1) & (size - 1);
			v = slots[h]! - 1;
		}
		if (v < 0) {
			v = used++;
			slots[h] = v + 1;
			cells[v * 3] = x;
			cells[v * 3 + 1] = y;
			cells[v * 3 + 2] = z;
			for (let k = 0; k < 3; k++) out[v * 3 + k] = pos[i * 3 + k]!;
		}
		index[i] = v;
	}
	const welded = new BufferGeometry();
	welded.setAttribute('position', new BufferAttribute(out.slice(0, used * 3), 3));
	welded.setIndex(new BufferAttribute(used > 65535 ? index : new Uint16Array(index), 1));
	return welded;
}

/**
 * An outline hull for a merged, flat-shaded mesh: its vertices welded and pushed out along smooth
 * normals, so the rim is even on thin arms and thick bellies alike (a scaled copy would thin out
 * near each pivot). It keeps those normals: the last quality step pushes the rim out further along them (#691).
 */
export function hull(source: BufferGeometry, by: number): BufferGeometry {
	const welded = weld(source);
	welded.computeVertexNormals();
	const p = welded.getAttribute('position');
	const n = welded.getAttribute('normal');
	for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by);
	return welded;
}

/**
 * Collects a creature's parts. `mass` parts also shape the outline; `detail` parts (claws, eyes,
 * trim) don't, so the outline stays one clean line round the body instead of inking every part.
 */
export class Creature {
	private readonly all: Parts;
	private readonly outline = new Parts(1);

	constructor(seed: number) {
		this.all = new Parts(seed);
	}

	get rng() {
		return this.all.rng;
	}

	mass(geo: BufferGeometry, o: PartOptions): this {
		this.outline.add(geo, o);
		return this.detail(geo, o);
	}

	/** A shape only the outline sees: a plain bell standing in for ragged cloth, whose folds would break the line up. */
	silhouette(geo: BufferGeometry): this {
		this.outline.add(geo, { color: 0 });
		return this;
	}

	detail(geo: BufferGeometry, o: PartOptions): this {
		this.all.add(geo, o);
		return this;
	}

	build(name: string, outline: number): { body: BufferGeometry; outline: BufferGeometry } {
		const body = this.all.build(name).geometry;
		const mass = this.outline.build(name).geometry;
		const shell = hull(mass, outline);
		mass.dispose();
		return { body, outline: shell };
	}
}

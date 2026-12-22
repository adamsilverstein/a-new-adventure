import { BufferGeometry, CatmullRomCurve3, LatheGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Parts, type PartOptions } from '../kit/parts';

export type Point = [number, number, number];

/** A tube through `points` whose radius runs from `from` to `to`: horns, claws, limbs and tails. Open at both ends. */
export function tapered(points: Point[], from: number, to: number, segments = 6, sides = 6): BufferGeometry {
	const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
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
 * An outline hull for a merged, flat-shaded mesh: its vertices welded and pushed out along smooth
 * normals, so the rim is even on thin arms and thick bellies alike (a scaled copy would thin out
 * near each pivot).
 */
export function hull(source: BufferGeometry, by: number): BufferGeometry {
	const bare = new BufferGeometry();
	bare.setAttribute('position', source.getAttribute('position').clone());
	const welded = mergeVertices(bare, 1e-3);
	bare.dispose();
	welded.computeVertexNormals();
	const p = welded.getAttribute('position');
	const n = welded.getAttribute('normal');
	for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by);
	welded.deleteAttribute('normal');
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

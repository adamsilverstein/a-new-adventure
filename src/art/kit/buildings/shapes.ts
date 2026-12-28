import type { Rng } from '@core/rng';
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, type Material, Shape, SphereGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, type PartOptions, type Parts, shape } from '../parts';

export type V3 = [number, number, number];

/** A piece's one merged mesh in a named group, as every kit piece returns. */
/** A window's glass on the front of a building, in its own space: where a lamp inside shows. */
export interface Pane {
	x: number;
	y: number;
	/** Just in front of the glass, behind its bars. */
	z: number;
	w: number;
	h: number;
	/** Which way it faces, radians from +z. Default 0. */
	yaw?: number;
}

export function wrap(name: string, p: Parts, material?: Material): Group {
	const g = new Group();
	g.name = name;
	g.add(p.build(`${name}:mesh`, material));
	return g;
}

/** Collects flat triangles, wound counter-clockwise seen from outside. */
export class Soup {
	private readonly verts: number[] = [];

	tri(a: V3, b: V3, c: V3): this {
		// Spelled out: spreading here is a sixth of a house's build time.
		this.verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
		return this;
	}

	quad(a: V3, b: V3, c: V3, d: V3): this {
		return this.tri(a, b, c).tri(a, c, d);
	}

	geometry(): BufferGeometry {
		return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(this.verts, 3));
	}
}

/** A number in [-by, by]. */
export const jig = (rng: Rng, by: number): number => (rng.next() * 2 - 1) * by;
/** One of `list`, evenly. */
export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length) % list.length]!;

/** Join two four-point rings, `a` below `b`, both counter-clockwise seen from +y. */
function band(s: Soup, a: V3[], b: V3[]): void {
	for (let i = 0; i < 4; i++) s.quad(a[i]!, a[(i + 1) % 4]!, b[(i + 1) % 4]!, b[i]!);
}

/** A hewn beam centred on the origin: a box whose corners are each a little off, so no two edges run quite parallel. */
export function beam(rng: Rng, w: number, h: number, d: number, rough = 0.012): BufferGeometry {
	const ring = (y: number): V3[] => ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, z]) => [(x * w) / 2 + jig(rng, rough), y + jig(rng, rough), (z * d) / 2 + jig(rng, rough)]);
	const a = ring(-h / 2);
	const b = ring(h / 2);
	const s = new Soup();
	band(s, a, b);
	s.quad(b[0]!, b[1]!, b[2]!, b[3]!).quad(a[3]!, a[2]!, a[1]!, a[0]!);
	return s.geometry();
}

/** A timber or board fixed flat to a face, `d` thick from z = 0, looking along +z. Four sides: its back and underside are never seen. */
export function batten(rng: Rng, w: number, h: number, d: number, rough = 0.01): BufferGeometry {
	const at = (z: number, by: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): V3 => [(x * w) / 2 + jig(rng, by), (y * h) / 2 + jig(rng, by), z + jig(rng, by * 0.5)]);
	const back = at(0, 0);
	const front = at(d, rough);
	const s = new Soup().quad(front[0]!, front[1]!, front[2]!, front[3]!);
	for (const i of [1, 2, 3]) s.quad(back[i]!, back[(i + 1) % 4]!, front[(i + 1) % 4]!, front[i]!);
	return s.geometry();
}

/** The outermost ways a piece looks back at the camera, which never turns: from high or low on the screen, and from either side. */
const TO_CAMERA = [[0, 0.56, 0.83], [0, 0.94, 0.34], [0.44, 0.56, 0.7], [-0.44, 0.56, 0.7]] as const;

/** A shape without the faces the camera can never see. Only for things in a shadow already: shadows are drawn from the far faces. Turn it little when placing it. */
export function seen(geo: BufferGeometry): BufferGeometry {
	const g = geo.index ? geo.toNonIndexed() : geo;
	const p = g.getAttribute('position');
	const s = new Soup();
	const at = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)];
	for (let i = 0; i < p.count; i += 3) {
		const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
		const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
		const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
		if (TO_CAMERA.some(([x, y, z]) => nx * x + ny * y + nz * z > 0)) s.tri(a, b, c);
	}
	return s.geometry();
}

/** The front of a timber let into a wall, `d` clear of z = 0. */
export function flush(rng: Rng, w: number, h: number, d: number): BufferGeometry {
	const [a, b, c, e] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): V3 => [(x * w) / 2 + jig(rng, 0.01), (y * h) / 2, d]);
	return new Soup().quad(a!, b!, c!, e!).geometry();
}

/**
 * An upright box, open above where something else always covers it: a faded piece shows every face turned to the camera, hidden or not.
 * Its underside never faces the camera, and keeps the sun off the floor inside.
 */
export function sleeve(w: number, h: number, d: number): BufferGeometry {
	const ring = (y: number): V3[] => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]];
	const s = new Soup();
	const low = ring(-h / 2);
	band(s, low, ring(h / 2));
	s.quad(low[3]!, low[2]!, low[1]!, low[0]!);
	return s.geometry();
}

/** A dressed stone standing on y = 0, its top edges worn round. No underside. */
export function block(rng: Rng, w: number, h: number, d: number, worn = 0.04): BufferGeometry {
	const ring = (y: number, inset: number, rough: number): V3[] =>
		([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, z]) => [x * (w / 2 - inset + jig(rng, rough)), y + jig(rng, rough * 0.6), z * (d / 2 - inset + jig(rng, rough))]);
	const a = ring(0, 0, 0);
	const b = ring(h - worn, 0, worn * 0.3);
	const c = ring(h, worn, worn * 0.45);
	const s = new Soup();
	band(s, a, b);
	band(s, b, c);
	s.quad(c[0]!, c[1]!, c[2]!, c[3]!);
	return s.geometry();
}

/** A stone's face set in a wall, looking along +z and standing `proud` of z = 0. It has no back, and no underside: the camera looks down. */
export function pillow(rng: Rng, w: number, h: number, proud: number, worn = 0.04): BufferGeometry {
	const e = Math.min(worn, w * 0.25, h * 0.25);
	const back = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): V3 => [(x * w) / 2, (y * h) / 2, -0.012]);
	const front = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): V3 => [x * (w / 2 - e + jig(rng, e * 0.5)), y * (h / 2 - e * (y < 0 ? 0.5 : 1) + jig(rng, e * 0.4)), proud * (0.75 + rng.next() * 0.25)]);
	const s = new Soup().quad(front[0]!, front[1]!, front[2]!, front[3]!);
	for (const i of [1, 2, 3]) s.quad(back[i]!, back[(i + 1) % 4]!, front[(i + 1) % 4]!, front[i]!);
	return s.geometry();
}

/** A flat outline in x and y given thickness `d`, centred on z = 0: ragged boards, gables, arrow heads. */
export function cutout(points: [number, number][], d: number): BufferGeometry {
	const outline = new Shape();
	points.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
	return new ExtrudeGeometry(outline, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

/** A sawn board, `w` long, with splintered ends across its wider side. Centred on the origin. */
export function board(rng: Rng, w: number, h: number, d: number, ragged = 0.05): BufferGeometry {
	const flat = d > h;
	const wide = flat ? d : h;
	const end = (s: number): [number, number][] => [-1, -0.35, 0.3, 1].map((t) => [s * (w / 2 - rng.next() * ragged), (s * t * wide) / 2 + (Math.abs(t) === 1 ? 0 : jig(rng, wide * 0.08))]);
	const g = cutout([...end(1), ...end(-1)], flat ? h : d);
	return flat ? g.rotateX(-Math.PI / 2) : g;
}

/** A nail or rivet head: a low four-sided stud on z = 0, facing +z. */
export const stud = (): BufferGeometry =>
	shape('stud', () => {
		const s = new Soup();
		const p: V3[] = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]];
		for (let i = 0; i < 4; i++) s.tri(p[i]!, p[(i + 1) % 4]!, [0, 0, 0.8]);
		return s.geometry();
	});

/**
 * One side of a piece to build on: `yaw` turns +z to face out of it, and `out` is how far the surface is from
 * (`cx`, `cz`). Parts on it are placed by [across, up, proud of the surface].
 */
export interface Face {
	yaw: number;
	out: number;
	cx?: number;
	cz?: number;
}

export type FaceOptions = Omit<PartOptions, 'rot'> & { at: V3; /** Turn in the face's own plane. */ rz?: number; /** Lean away from the face. */ rx?: number; ry?: number };

/** Add a part made facing +z onto a face. */
export function on(p: Parts, f: Face, geo: BufferGeometry, { rz = 0, rx = 0, ry = 0, at: [t, y, o], ...rest }: FaceOptions): void {
	const c = Math.cos(f.yaw);
	const s = Math.sin(f.yaw);
	const z = f.out + o;
	p.add(geo, { ...rest, at: [(f.cx ?? 0) + c * t + s * z, y, (f.cz ?? 0) - s * t + c * z], rot: [rx, f.yaw + ry, rz] });
}

/** Two folded triangles: a leaf 1 long, its stalk at the origin, hanging down and facing +z. */
export const leaf = () => shape('ivy-leaf', () => new Soup().tri([0, 0, 0], [0, -1, 0.08], [0.42, -0.4, -0.12]).tri([0, 0, 0], [-0.42, -0.4, -0.12], [0, -1, 0.08]).geometry());
const LEAVES = [PALETTE.leafDark, 0x3c7430, PALETTE.leaf, 0x67a03c];

/** Ivy on a face: leaves overlapping like tiles over a dark mass, thinning to a trail below. `w` by `h`, centred at `t`, hanging from `y`. */
export function ivy(p: Parts, f: Face, { t, y, w, h, n }: { t: number; y: number; w: number; h: number; n: number }): void {
	const { rng } = p;
	on(p, f, lumpy(new SphereGeometry(0.5, 6, 4), 0.2, Math.round(t * 100) + 7), { color: 0x234a22, top: PALETTE.leafDark, at: [t, y - h * 0.36, 0], scale: [w * 0.7, h * 0.72, 0.14] });
	for (let i = 0; i < n; i++) {
		// Rows from the bottom up, so the upper leaves lie over the lower ones.
		const down = 1 - i / n;
		const wide = w * (1 - down * down * 0.75);
		const size = 0.2 + rng.next() * 0.12;
		const across = jig(rng, 0.5);
		on(p, f, leaf(), {
			color: pick(rng, LEAVES),
			top: pick(rng, LEAVES),
			at: [t + across * wide, y - down * (h - size) + jig(rng, 0.06), 0.03 + (0.25 - across * across) * 0.36 + rng.next() * 0.04],
			scale: [size, size, size],
			rz: jig(rng, 0.7),
			rx: -0.25 - rng.next() * 0.45,
			ry: across * 0.9,
		});
	}
}

/** A clump of leaves round a point, facing up and outwards: the crown on a gate, a sprig on a sill. */
export function foliage(p: Parts, at: V3, r: V3, n: number, size = 0.3): void {
	const { rng } = p;
	p.add(lumpy(new SphereGeometry(1, 7, 5), 0.18, Math.round(at[0] * 100) + 3), { color: 0x234a22, top: 0x437c30, at, scale: [r[0] * 0.92, r[1] * 0.92, r[2] * 0.92] });
	for (let i = 0; i < n; i++) {
		// An even spiral over the upper three quarters of the ball.
		const y = -0.5 + (1.5 * (i + 0.5)) / n;
		const a = i * 2.39996 + jig(rng, 0.3);
		const flat = Math.sqrt(Math.max(0, 1 - y * y));
		const s = size * (0.8 + rng.next() * 0.5);
		p.add(leaf(), {
			color: pick(rng, LEAVES),
			top: y > 0.3 ? pick(rng, [PALETTE.leaf, PALETTE.leafLight, 0x67a03c]) : pick(rng, LEAVES),
			at: [at[0] + Math.sin(a) * flat * r[0], at[1] + y * r[1] + s * 0.3 * (1 - Math.max(0, y)), at[2] + Math.cos(a) * flat * r[2]],
			rot: [-0.35 - Math.max(0, y) * 0.9, a, jig(rng, 0.5)],
			scale: [s, s, s],
		});
	}
}

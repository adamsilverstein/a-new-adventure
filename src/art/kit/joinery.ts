import { BufferGeometry, Color, ConeGeometry, Float32BufferAttribute, LatheGeometry, Vector2, Vector3 } from 'three';
import { type PartOptions, type Parts, shape } from './parts';

/** Building blocks for made things: worn boards, straps, studs and turned vessels. */

type V3 = [number, number, number];

/** A flat-faced geometry from the faces of a convex solid (all or some of them), each turned to face outward. */
export function convex(faces: V3[][]): BufferGeometry {
	const centre = new Vector3();
	let n = 0;
	for (const v of faces.flat()) {
		centre.add(new Vector3(...v));
		n++;
	}
	centre.divideScalar(Math.max(1, n));
	const out: number[] = [];
	const ab = new Vector3();
	const ac = new Vector3();
	const from = new Vector3();
	for (const f of faces) {
		for (let i = 1; i < f.length - 1; i++) {
			const [a, b, c] = [f[0]!, f[i]!, f[i + 1]!];
			ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
			ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
			from.set(a[0], a[1], a[2]).sub(centre);
			const outward = ab.cross(ac).dot(from) >= 0;
			out.push(...a, ...(outward ? b : c), ...(outward ? c : b));
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(out, 3));
	return geo;
}

/** A convex outline in (z, y) run along x. `caps` closes the ends. */
export function prism(outline: [number, number][], length: number, caps = true): BufferGeometry {
	const x = length / 2;
	const faces: V3[][] = outline.map(([z, y], i) => {
		const [z1, y1] = outline[(i + 1) % outline.length]!;
		return [
			[-x, y, z],
			[x, y, z],
			[x, y1, z1],
			[-x, y1, z1],
		];
	});
	if (caps) for (const s of [-x, x]) faces.push(outline.map(([z, y]) => [s, y, z]));
	return convex(faces);
}

/** Brighter or darker by `k`. */
export const shade = (hex: number, k: number): number => new Color(hex).multiplyScalar(k).getHex();

export interface BoardOptions extends Omit<PartOptions, 'tint'> {
	/** Width of the worn edge round the front face. Default 1.2 cm. */
	worn?: number;
	/** Colour of the worn edge. Default: the face, lighter. */
	edge?: number;
	/** `face` leaves only the front and its worn edge, for a panel set into something solid. `open` leaves off the back. */
	sides?: 'all' | 'open' | 'face';
	/** How far this board's shade may stray from `color`, so no two match. Default 0.1. */
	vary?: number;
}

/**
 * A board `w` by `h` by `d`, its front (+z) face bevelled to a paler worn edge: planks, straps,
 * rails and dressed stone. 10 to 20 triangles.
 */
export function board(p: Parts, w: number, h: number, d: number, o: BoardOptions): void {
	const c = Math.min(o.worn ?? 0.012, w * 0.3, h * 0.3, d);
	const k = 1 + (p.rng.next() * 2 - 1) * (o.vary ?? 0.1);
	const color = shade(o.color, k);
	const top = o.top === undefined ? undefined : shade(o.top, k);
	const quad = (x: number, y: number, z: number): V3[] => [
		[-x, -y, z],
		[x, -y, z],
		[x, y, z],
		[-x, y, z],
	];
	const back = quad(w / 2, h / 2, -d / 2);
	const lip = quad(w / 2, h / 2, d / 2 - c);
	const face = quad(w / 2 - c, h / 2 - c, d / 2);
	const ring = (a: V3[], b: V3[]) => a.map((v, i) => [v, a[(i + 1) % 4]!, b[(i + 1) % 4]!, b[i]!]);
	const sides = o.sides ?? 'all';
	const body = [face];
	if (sides !== 'face') body.push(...ring(back, lip));
	if (sides === 'all') body.push(back);
	// Drawn from the origin: a lone front face has no inside to turn away from.
	p.add(facing(body), { ...o, color, top, tint: 0.02 });
	p.add(facing(ring(lip, face)), { ...o, color: o.edge ?? shade(color, 1.35), top: undefined, tint: 0.05 });
}

/** `convex` about the origin. */
function facing(faces: V3[][]): BufferGeometry {
	// Mirrored copies balance the centre, then only the first half is kept.
	const geo = convex([...faces, ...faces.map((f) => f.map(([x, y, z]): V3 => [-x, -y, -z]))]);
	const pos = geo.getAttribute('position').array as Float32Array;
	geo.setAttribute('position', new Float32BufferAttribute(pos.slice(0, pos.length / 2), 3));
	return geo;
}

/** A rivet or nail head facing +z. Turn it with `rot`. */
export const stud = (r = 0.018): BufferGeometry => shape(`stud:${r}`, () => new ConeGeometry(r, r * 0.8, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, r * 0.4));

/** How far out of true `turned` leaves a vessel at angle `a`: a factor on its radius. */
export const outOfTrue = (a: number, wobble: number, seed: number): number => 1 + wobble * (Math.sin(a * 2 + seed) + 0.6 * Math.sin(a * 3 + seed * 1.7));

/** A lathe of [radius, y] points, bottom to top, a little out of true so it reads as thrown by hand. */
export function turned(points: [number, number][], segments: number, wobble = 0, seed = 0): BufferGeometry {
	const geo = new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), segments);
	if (!wobble) return geo;
	const pos = geo.getAttribute('position');
	for (let i = 0; i < pos.count; i++) {
		const a = Math.round((Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2)) * segments) * ((Math.PI * 2) / segments);
		const k = outOfTrue(a, wobble, seed);
		pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
	}
	return geo;
}

/** An iron hoop round something turned: flat, with bevelled edges. */
export const hoop = (r: number, y: number, h: number, thick: number, segments: number): BufferGeometry =>
	turned(
		[
			[r - thick, y - h / 2],
			[r + thick * 0.8, y - h / 2 + thick * 0.5],
			[r + thick * 0.8, y + h / 2 - thick * 0.5],
			[r - thick, y + h / 2],
		],
		segments,
	);

/** Buttoned cloth: `nx` by `ny` cushions on a `w` by `h` panel facing +z. */
export function quilted(w: number, h: number, nx: number, ny: number, depth: number): BufferGeometry {
	const out: number[] = [];
	for (let i = 0; i < nx; i++) {
		for (let j = 0; j < ny; j++) {
			const [x0, x1] = [-w / 2 + (i * w) / nx, -w / 2 + ((i + 1) * w) / nx];
			const [y0, y1] = [-h / 2 + (j * h) / ny, -h / 2 + ((j + 1) * h) / ny];
			const mid = [(x0 + x1) / 2, (y0 + y1) / 2, depth];
			const ring = [
				[x0, y0, 0],
				[x1, y0, 0],
				[x1, y1, 0],
				[x0, y1, 0],
			];
			ring.forEach((v, k) => out.push(...v, ...ring[(k + 1) % 4]!, ...mid));
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(out, 3));
	return geo;
}

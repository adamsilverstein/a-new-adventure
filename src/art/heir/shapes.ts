import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export type Point = [number, number, number];

export const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

/** One horizontal cross-section of a loft: an ellipse at height `y`, reshaped by `k` (radius multiplier at angle a, 0 = +z, a quarter turn = +x). */
export interface Ring {
	y: number;
	rx: number;
	rz?: number;
	x?: number;
	z?: number;
	k?: (a: number) => number;
}

/** Turn every face outwards, whichever way the shape was built, so mirrored parts need no special care. */
function outward(p: Float32Array, index: Uint16Array): BufferGeometry {
	let x = 0;
	let y = 0;
	let z = 0;
	for (let i = 0; i < p.length; i += 3) {
		x += p[i]!;
		y += p[i + 1]!;
		z += p[i + 2]!;
	}
	x /= p.length / 3;
	y /= p.length / 3;
	z /= p.length / 3;
	let volume = 0;
	for (let t = 0; t < index.length; t += 3) {
		const a = index[t]! * 3;
		const b = index[t + 1]! * 3;
		const c = index[t + 2]! * 3;
		const bx = p[b]! - x;
		const by = p[b + 1]! - y;
		const bz = p[b + 2]! - z;
		const cx = p[c]! - x;
		const cy = p[c + 1]! - y;
		const cz = p[c + 2]! - z;
		volume += (p[a]! - x) * (by * cz - bz * cy) + (p[a + 1]! - y) * (bz * cx - bx * cz) + (p[a + 2]! - z) * (bx * cy - by * cx);
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new BufferAttribute(p, 3));
	geo.setIndex(new BufferAttribute(volume < 0 ? index.reverse() : index, 1));
	return geo;
}

/** Join `rings` of `sides` points each into a tube, with a fan over each end when `caps`. */
function skinRings(rings: Point[][], caps: boolean): BufferGeometry {
	const sides = rings[0]!.length;
	const positions = new Float32Array(rings.length * sides * 3);
	let n = 0;
	for (const ring of rings) {
		for (const point of ring) {
			positions[n++] = point[0];
			positions[n++] = point[1];
			positions[n++] = point[2];
		}
	}
	const index = new Uint16Array((rings.length - 1) * sides * 6 + (caps ? (sides - 2) * 6 : 0));
	n = 0;
	const face = (a: number, b: number, c: number) => {
		index[n++] = a;
		index[n++] = b;
		index[n++] = c;
	};
	for (let r = 0; r < rings.length - 1; r++) {
		for (let i = 0; i < sides; i++) {
			const a = r * sides + i;
			const b = r * sides + ((i + 1) % sides);
			face(a, b, a + sides);
			face(b, b + sides, a + sides);
		}
	}
	if (caps) {
		const last = (rings.length - 1) * sides;
		for (let i = 1; i < sides - 1; i++) {
			face(0, i + 1, i);
			face(last, last + i, last + i + 1);
		}
	}
	return outward(positions, index);
}

/** A solid of horizontal rings, in either order: torsos, sleeves, boots, belts. */
export function loft(rings: Ring[], sides: number, caps = false): BufferGeometry {
	return skinRings(
		rings.map((r) =>
			Array.from({ length: sides }, (_, i): Point => {
				const a = (i / sides) * Math.PI * 2;
				const k = r.k?.(a) ?? 1;
				return [(r.x ?? 0) + Math.sin(a) * r.rx * k, r.y, (r.z ?? 0) + Math.cos(a) * (r.rz ?? r.rx) * k];
			}),
		),
		caps,
	);
}

/** A closed tube through `points`, one radius each: fingers, brows, the nose, quillons. */
export function tube(points: Point[], radii: number[], sides = 5): BufferGeometry {
	const p = points.map((q) => new Vector3(...q));
	const normal = new Vector3();
	const rings = p.map((at, i): Point[] => {
		const along = p[Math.min(i + 1, p.length - 1)]!.clone().sub(p[Math.max(i - 1, 0)]!).normalize();
		// Carry the first normal along the path, so the tube never twists.
		if (i === 0) normal.set(Math.abs(along.x) < 0.8 ? 1 : 0, Math.abs(along.x) < 0.8 ? 0 : 1, 0);
		normal.addScaledVector(along, -normal.dot(along)).normalize();
		const side = new Vector3().crossVectors(along, normal);
		return Array.from({ length: sides }, (_, s): Point => {
			const a = (s / sides) * Math.PI * 2;
			const v = at.clone().addScaledVector(normal, Math.cos(a) * radii[i]!).addScaledVector(side, Math.sin(a) * radii[i]!);
			return [v.x, v.y, v.z];
		});
	});
	return skinRings(rings, true);
}

/**
 * A lock of hair along `points`: a ridged blade, `widths[i]` to either side, its ridge `thick`
 * proud on the side away from `centre`. Two lit faces per lock, so hair reads as strands.
 */
export function lock(points: Point[], widths: number[], thick: number, centre: Point): BufferGeometry {
	const p = points.map((q) => new Vector3(...q));
	const c = new Vector3(...centre);
	const rings = p.map((at, i): Point[] => {
		const along = p[Math.min(i + 1, p.length - 1)]!.clone().sub(p[Math.max(i - 1, 0)]!).normalize();
		const out = at.clone().sub(c);
		out.addScaledVector(along, -out.dot(along)).normalize();
		const side = new Vector3().crossVectors(along, out);
		const w = widths[i]!;
		const ridge = thick * Math.min(1, w / Math.max(...widths) + 0.1);
		return [at.clone().addScaledVector(side, w), at.clone().addScaledVector(out, ridge), at.clone().addScaledVector(side, -w)].map((v): Point => [v.x, v.y, v.z]);
	});
	return skinRings(rings, true);
}

/** An open sheet of `cols` by `rows` quads from `at(u, v)`; its front faces the side `u` cross `v` points to. */
export function sheet(cols: number, rows: number, at: (u: number, v: number) => Point): BufferGeometry {
	const positions: number[] = [];
	const index: number[] = [];
	for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) positions.push(...at(c / cols, r / rows));
	for (let r = 0; r < rows; r++) {
		for (let c = 0; c < cols; c++) {
			const a = r * (cols + 1) + c;
			index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geo.setIndex(index);
	return geo;
}

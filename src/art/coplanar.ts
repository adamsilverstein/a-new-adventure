import { DoubleSide, type Material, Matrix4, Mesh, type Object3D, Raycaster, type Side, Vector3 } from 'three';

/**
 * Surfaces that share a plane (#442). Two faces on one plane, facing the same way, fight in the depth
 * buffer and show as flicker when the camera moves (#435). Used by kit tests and `npm run art:coplanar`.
 */
export interface CoplanarPair {
	/** The two meshes' names (or their nearest named parent's). The same name twice is one mesh against itself. */
	a: string;
	b: string;
	self: boolean;
	/** Overlap the camera can see, cm². */
	cm2: number;
	/** Centre of the largest visible overlap, world space, and the plane's normal. */
	at: [number, number, number];
	normal: [number, number, number];
	/** Either mesh is see-through or writes no depth: it blends rather than fights. */
	transparent: boolean;
}

export interface CoplanarOptions {
	/** Faces this close are one plane, metres. 1 mm is about the depth buffer's step at the game camera's distance. */
	tolerance?: number;
	/** Pairs that overlap less than this are left out, m². */
	minArea?: number;
	/**
	 * The ways the camera looks. A face turned from all of them is culled, so never fights. Without them,
	 * every face counts. The game camera keeps one heading, but a piece off to one side of the screen is
	 * seen a little from that side, so pass the heading turned left and right too.
	 */
	views?: Vector3[];
	/** Ray-cast each overlap back along every view and drop the ones something solid covers from all of them. */
	occlusion?: boolean;
}

interface Tri {
	id: number;
	mesh: number;
	v: Vector3[];
	n: Vector3;
	d: number;
}

type P2 = [number, number];

const shown = (o: Object3D, root: Object3D) => {
	for (let p: Object3D | null = o; p && p !== root.parent; p = p.parent) if (!p.visible) return false;
	return true;
};
const materialOf = (m: Mesh): Material | undefined => (Array.isArray(m.material) ? m.material[0] : m.material);
const isSolid = (m: Material | undefined) => !!m && m.visible !== false && m.colorWrite !== false && !m.transparent && m.depthWrite !== false;

function labelOf(o: Object3D, root: Object3D): string {
	const names: string[] = [];
	for (let p: Object3D | null = o; p && p !== root && names.length < 3; p = p.parent) if (p.name) names.push(p.name);
	return names.join(' < ') || o.type;
}

function area2(p: P2[]): number {
	let s = 0;
	for (let i = 0; i < p.length; i++) {
		const a = p[i]!;
		const b = p[(i + 1) % p.length]!;
		s += a[0] * b[1] - b[0] * a[1];
	}
	return s / 2;
}

/** Sutherland-Hodgman: the part of convex `subject` inside counter-clockwise convex `clip`. */
function clipPoly(subject: P2[], clip: P2[]): P2[] {
	let out = subject;
	for (let i = 0; i < clip.length && out.length; i++) {
		const a = clip[i]!;
		const b = clip[(i + 1) % clip.length]!;
		const side = (p: P2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
		const input = out;
		out = [];
		for (let j = 0; j < input.length; j++) {
			const p = input[j]!;
			const q = input[(j + 1) % input.length]!;
			const sp = side(p);
			const sq = side(q);
			if (sq >= 0) {
				if (sp < 0) out.push(lerp2(p, q, sp / (sp - sq)));
				out.push(q);
			} else if (sp >= 0) out.push(lerp2(p, q, sp / (sp - sq)));
		}
	}
	return out;
}
const lerp2 = (p: P2, q: P2, t: number): P2 => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];

/** Every pair of meshes under `root` (or one mesh against itself) with faces that share a plane and overlap. */
export function findCoplanar(root: Object3D, options: CoplanarOptions = {}): CoplanarPair[] {
	const tolerance = options.tolerance ?? 0.001;
	const minArea = options.minArea ?? 0.5e-4;
	const toCameras = (options.views ?? []).map((v) => v.clone().normalize().negate());
	root.updateWorldMatrix(true, true);

	const meshes: { label: string; transparent: boolean; object: Mesh }[] = [];
	const tris: Tri[] = [];
	const world = new Matrix4();
	const instance = new Matrix4();
	root.traverse((o) => {
		if (!(o instanceof Mesh) || (o as { isSkinnedMesh?: boolean }).isSkinnedMesh || !shown(o, root)) return;
		const mat = materialOf(o);
		if (!mat || mat.visible === false || mat.colorWrite === false) return;
		const pos = o.geometry.getAttribute('position');
		// Instanced geometry (the grass) is placed by its shader, so its faces aren't where its positions say.
		if (!pos || (o.geometry as { isInstancedBufferGeometry?: boolean }).isInstancedBufferGeometry) return;
		const index = o.geometry.index;
		const count = index ? index.count : pos.count;
		const id = meshes.length;
		meshes.push({ label: labelOf(o, root), transparent: !isSolid(mat), object: o });
		const instances = (o as { isInstancedMesh?: boolean }).isInstancedMesh ? (o as unknown as { count: number }).count : 1;
		for (let k = 0; k < instances; k++) {
			world.copy(o.matrixWorld);
			if (instances > 1 || (o as { isInstancedMesh?: boolean }).isInstancedMesh) {
				(o as unknown as { getMatrixAt(i: number, m: Matrix4): void }).getMatrixAt(k, instance);
				world.multiply(instance);
			}
			for (let i = 0; i + 2 < count; i += 3) {
				const v = [0, 1, 2].map((j) => {
					const vi = index ? index.getX(i + j) : i + j;
					return new Vector3(pos.getX(vi), pos.getY(vi), pos.getZ(vi)).applyMatrix4(world);
				});
				const n = new Vector3().subVectors(v[1]!, v[0]!).cross(new Vector3().subVectors(v[2]!, v[0]!));
				const len = n.length();
				if (len < 1e-8) continue;
				n.divideScalar(len);
				// Culled from the game's camera: it can't fight what it never draws.
				if (toCameras.length && mat.side !== DoubleSide && toCameras.every((c) => n.dot(c) <= 0.02)) continue;
				tris.push({ id: tris.length, mesh: id, v, n, d: n.dot(v[0]!) });
			}
		}
	});

	// Buckets by plane: the normal to about a degree, the offset to `tolerance`; the next offset bucket is checked too.
	const key = (n: Vector3, dq: number) => `${Math.round(n.x * 60)},${Math.round(n.y * 60)},${Math.round(n.z * 60)},${dq}`;
	const buckets = new Map<string, Tri[]>();
	for (const t of tris) {
		const k = key(t.n, Math.round(t.d / tolerance));
		let list = buckets.get(k);
		if (!list) buckets.set(k, (list = []));
		list.push(t);
	}

	const solids: Mesh[] = meshes.filter((m) => !m.transparent).map((m) => m.object);
	const ray = new Raycaster();
	const covered = (at: Vector3, n: Vector3): boolean => {
		if (!options.occlusion || !toCameras.length) return false;
		const from = at.clone().addScaledVector(n, 0.005);
		ray.far = 40;
		return toCameras.every((c) => {
			if (n.dot(c) <= 0.02) return true;
			ray.set(from, c);
			return ray.intersectObjects(solids, false).length > 0;
		});
	};

	// A ray that starts inside a closed piece leaves through its back faces: count those as cover too.
	const sides = new Map<Material, Side>();
	if (options.occlusion) for (const m of solids) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if (!sides.has(mat)) sides.set(mat, mat.side);
	for (const mat of sides.keys()) mat.side = DoubleSide;
	const pairs = new Map<string, { a: number; b: number; area: number; biggest: number; at: Vector3; n: Vector3 }>();
	try {
		for (const [k, list] of buckets) {
			const [nx, ny, nz, dq] = k.split(',').map(Number) as [number, number, number, number];
			const next = buckets.get(`${nx},${ny},${nz},${dq + 1}`);
			const n0 = list[0]!.n;
			const u = new Vector3(Math.abs(n0.x) < 0.9 ? 1 : 0, Math.abs(n0.x) < 0.9 ? 0 : 1, 0).cross(n0).normalize();
			const w = n0.clone().cross(u);
			const flat = (t: Tri) => {
				const p = t.v.map((x): P2 => [x.dot(u), x.dot(w)]);
				if (area2(p) < 0) p.reverse();
				const xs = p.map((q) => q[0]);
				const ys = p.map((q) => q[1]);
				return { t, p, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] };
			};
			const A = list.map(flat);
			for (const B of next ? [A, next.map(flat)] : [A]) {
				for (let i = 0; i < A.length; i++) {
					for (let j = B === A ? i + 1 : 0; j < B.length; j++) {
						const a = A[i]!;
						const b = B[j]!;
						if (Math.abs(a.t.d - b.t.d) > tolerance || a.t.n.dot(b.t.n) < 0.9998) continue;
						if (a.box[1] <= b.box[0] || b.box[1] <= a.box[0] || a.box[3] <= b.box[2] || b.box[3] <= a.box[2]) continue;
						const poly = clipPoly(a.p, b.p);
						if (poly.length < 3) continue;
						const s = area2(poly);
						if (s < 1e-7) continue;
						const cx = poly.reduce((q, p) => q + p[0], 0) / poly.length;
						const cy = poly.reduce((q, p) => q + p[1], 0) / poly.length;
						const at = u.clone().multiplyScalar(cx).addScaledVector(w, cy);
						// Up the bucket's normal onto a's own plane, which may lean a little from it.
						at.addScaledVector(n0, (a.t.d - a.t.n.dot(at)) / a.t.n.dot(n0));
						// Far from the origin, two planes a degree apart can share an offset and still be centimetres apart here.
						if (Math.abs(b.t.n.dot(at) - b.t.d) > tolerance) continue;
						if (covered(at, a.t.n)) continue;
						const pk = `${Math.min(a.t.mesh, b.t.mesh)}:${Math.max(a.t.mesh, b.t.mesh)}`;
						let e = pairs.get(pk);
						if (!e) pairs.set(pk, (e = { a: a.t.mesh, b: b.t.mesh, area: 0, biggest: 0, at, n: a.t.n }));
						e.area += s;
						if (s > e.biggest) Object.assign(e, { biggest: s, at, n: a.t.n });
					}
				}
			}
		}

	} finally {
		for (const [mat, side] of sides) mat.side = side;
	}

	const round = (v: Vector3, f = 1000): [number, number, number] => [Math.round(v.x * f) / f, Math.round(v.y * f) / f, Math.round(v.z * f) / f];
	return [...pairs.values()]
		.filter((e) => e.area >= minArea)
		.sort((x, y) => y.area - x.area)
		.map((e) => ({
			a: meshes[e.a]!.label,
			b: meshes[e.b]!.label,
			self: e.a === e.b,
			cm2: Math.round(e.area * 1e5) / 10,
			at: round(e.at),
			normal: round(e.n),
			transparent: meshes[e.a]!.transparent || meshes[e.b]!.transparent,
		}));
}

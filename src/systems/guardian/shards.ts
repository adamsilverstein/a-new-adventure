import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

/**
 * Breaks a stone (#637): its triangles are cut into the cells round a few seeds, and every cut is closed with
 * a face of its own that can glow. Works on any vertex-coloured triangle soup that is roughly convex.
 */
export interface Shard {
	/** The stone's own skin on this piece, and the raw faces inside, both about `at`. */
	skin: BufferGeometry;
	core: BufferGeometry;
	/** The middle of the piece, in the stone's frame. */
	at: Vector3;
}

/** A corner: position then colour. */
type Corner = [number, number, number, number, number, number];
interface Plane {
	n: Vector3;
	d: number;
}

const over = ({ n, d }: Plane, c: Corner) => n.x * c[0] + n.y * c[1] + n.z * c[2] - d;

/** The part of a polygon on the near side of a plane; points made by the cut are added to `rim`. */
function clip(points: Corner[], plane: Plane, rim: Corner[]): Corner[] {
	const out: Corner[] = [];
	for (let i = 0; i < points.length; i++) {
		const a = points[i]!;
		const b = points[(i + 1) % points.length]!;
		const [da, db] = [over(plane, a), over(plane, b)];
		if (da <= 0) out.push(a);
		if (da > 0 === db > 0) continue;
		const t = da / (da - db);
		const p = a.map((v, k) => v + (b[k]! - v) * t) as Corner;
		out.push(p);
		rim.push(p);
	}
	return out;
}

function trianglesOf(geometry: BufferGeometry): Corner[][] {
	const pos = geometry.getAttribute('position');
	const col = geometry.getAttribute('color');
	const index = geometry.index;
	const corner = (k: number): Corner => {
		const i = index ? index.getX(k) : k;
		return [pos.getX(i), pos.getY(i), pos.getZ(i), col.getX(i), col.getY(i), col.getZ(i)];
	};
	return Array.from({ length: (index ? index.count : pos.count) / 3 }, (_, t) => [corner(t * 3), corner(t * 3 + 1), corner(t * 3 + 2)]);
}

function build(polygons: Corner[][], at: Vector3): BufferGeometry {
	const position: number[] = [];
	const color: number[] = [];
	for (const p of polygons) {
		for (let i = 1; i < p.length - 1; i++) {
			for (const c of [p[0]!, p[i]!, p[i + 1]!]) {
				position.push(c[0] - at.x, c[1] - at.y, c[2] - at.z);
				color.push(c[3], c[4], c[5]);
			}
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(position, 3));
	g.setAttribute('color', new Float32BufferAttribute(color, 3));
	g.computeVertexNormals();
	g.computeBoundingSphere();
	return g;
}

const HOT: [number, number, number] = [1, 0.93, 0.68];
const RIM: [number, number, number] = [1, 0.55, 0.16];

/** The face a cut leaves: the outline of its points, hottest in the middle. The rim's points come from every layer of the skin, so only the outermost count. */
function face(rim: Corner[], { n }: Plane): Corner[][] {
	if (rim.length < 3) return [];
	const u = new Vector3(n.y, -n.x, 0);
	if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
	u.normalize();
	const v = n.clone().cross(u);
	const flat = rim.map((c) => ({ c, x: c[0] * u.x + c[1] * u.y + c[2] * u.z, y: c[0] * v.x + c[1] * v.y + c[2] * v.z })).sort((a, b) => a.x - b.x || a.y - b.y);
	const half = (points: typeof flat) => {
		const out: typeof flat = [];
		for (const p of points) {
			while (out.length > 1) {
				const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
				if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-7) break;
				out.pop();
			}
			out.push(p);
		}
		return out.slice(0, -1);
	};
	const hull = [...half(flat), ...half([...flat].reverse())];
	if (hull.length < 3) return [];
	const mid = [0, 1, 2].map((k) => hull.reduce((sum, p) => sum + p.c[k]!, 0) / hull.length);
	const centre: Corner = [mid[0]!, mid[1]!, mid[2]!, ...HOT];
	const edge = hull.map(({ c }): Corner => [c[0], c[1], c[2], ...RIM]);
	return edge.map((c, i) => [centre, c, edge[(i + 1) % edge.length]!]);
}

/** Cut `geometry` at `foot` metres up: the part below, which stays, and the part above in one piece per seed. */
export function shatter(geometry: BufferGeometry, foot: number, seeds: readonly Vector3[]): { stump: BufferGeometry; shards: Shard[] } {
	const below: Plane = { n: new Vector3(0, 1, 0), d: foot };
	const above: Plane = { n: new Vector3(0, -1, 0), d: -foot };
	const whole = trianglesOf(geometry);
	const cut = (from: Corner[][], plane: Plane) => {
		const rim: Corner[] = [];
		return { kept: from.map((p) => clip(p, plane, rim)).filter((p) => p.length > 2), rim };
	};
	const stone = cut(whole, above);
	const shards = seeds.map((seed): Shard => {
		let kept = stone.kept;
		const cuts: { plane: Plane; polygons: Corner[][] }[] = [{ plane: above, polygons: face(stone.rim, above) }];
		for (const other of seeds) {
			if (other === seed) continue;
			const n = other.clone().sub(seed);
			const plane = { n, d: (other.lengthSq() - seed.lengthSq()) / 2 };
			const next = cut(kept, plane);
			// The faces already there are cut too, and the new one is what this cut opened.
			for (const c of cuts) c.polygons = c.polygons.map((p) => clip(p, plane, [])).filter((p) => p.length > 2);
			kept = next.kept;
			cuts.push({ plane, polygons: face(next.rim, plane) });
		}
		const at = new Vector3();
		let n = 0;
		for (const c of kept.flat()) {
			at.add(new Vector3(c[0], c[1], c[2]));
			n++;
		}
		at.divideScalar(Math.max(1, n));
		return { skin: build(kept, at), core: build(cuts.flatMap((c) => c.polygons), at), at };
	});
	return { stump: build(cut(whole, below).kept, new Vector3()), shards };
}

import { Rng } from '@core/rng';
import { Box3, type Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hewn, Stone } from './carve';
import { kit } from './index';

const SEEDS = [1, 2, 3, 7, 19, 40, 101];

/** Volume by the divergence theorem: right only if every face is there and winds outwards. */
function volume(s: Stone): number {
	let v = 0;
	for (const { points } of s.facets) for (let i = 1; i < points.length - 1; i++) v += points[0]!.dot(points[i]!.clone().cross(points[i + 1]!)) / 6;
	return v;
}

describe('cut stone', () => {
	it('stays closed when a corner comes off', () => {
		const s = new Stone([0, 0, 0], [1, 1, 1]);
		expect(volume(s)).toBeCloseTo(1, 6);
		// The plane through three neighbours of the corner takes a sixth of the cube.
		s.cut(new Vector3(1, 1, 1), 2 / Math.sqrt(3));
		expect(s.facets).toHaveLength(7);
		expect(volume(s)).toBeCloseTo(5 / 6, 6);
	});

	it('is left whole by a cut that misses it, or would take all of it', () => {
		const s = new Stone([0, 0, 0], [1, 1, 1]);
		s.cut(new Vector3(1, 0, 0), 2).cut(new Vector3(1, 0, 0), -2);
		expect(volume(s)).toBeCloseTo(1, 6);
	});

	it.each(SEEDS)('hewn stones are solid, convex and inside their footprint (seed %i)', (seed) => {
		const s = hewn(new Rng(seed), { w: 1.2, d: 0.8, h: 0.7 });
		const points = s.facets.flatMap((f) => f.points);
		const box = new Box3().setFromPoints(points);
		expect(box.max.x - box.min.x).toBeLessThanOrEqual(1.2 + 1e-6);
		expect(box.max.z - box.min.z).toBeLessThanOrEqual(0.8 + 1e-6);
		expect(box.max.y).toBeLessThanOrEqual(0.7 + 1e-6);
		expect(box.max.y).toBeGreaterThan(0.45);
		expect(volume(s)).toBeGreaterThan(0.2);
		for (const f of s.facets) for (const p of points) expect(f.n.dot(p) - f.d).toBeLessThan(1e-3);
	});
});

describe('what world/ lays on the stones', () => {
	it.each(SEEDS)('keeps a waystone\'s face just behind its rune (seed %i)', (seed) => {
		// world/ hangs the rune ring at (0, 1.35), 0.31 to 0.38 out from the middle, 0.26 m across.
		const mesh = kit.standingStone({ w: 0.9, d: 0.7, h: 2.2, seed }).children[0] as Mesh;
		const pos = mesh.geometry.getAttribute('position');
		let front = -Infinity;
		const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
		for (let i = 0; i < pos.count; i += 3) {
			a.fromBufferAttribute(pos, i);
			b.fromBufferAttribute(pos, i + 1);
			c.fromBufferAttribute(pos, i + 2);
			// Where the face crosses the line through each point of the ring.
			for (let k = 0; k < 12; k++) {
				const x = Math.sin((k / 12) * Math.PI * 2) * 0.26;
				const y = 1.35 + Math.cos((k / 12) * Math.PI * 2) * 0.26;
				const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
				if (Math.abs(area) < 1e-9) continue;
				const u = ((b.x - x) * (c.y - y) - (b.y - y) * (c.x - x)) / area;
				const v = ((c.x - x) * (a.y - y) - (c.y - y) * (a.x - x)) / area;
				if (u < 0 || v < 0 || u + v > 1) continue;
				front = Math.max(front, a.z * u + b.z * v + c.z * (1 - u - v));
			}
		}
		expect(front).toBeGreaterThan(0.24);
		expect(front).toBeLessThan(0.37);
	});

	it.each(SEEDS)('keeps the small, repeated pieces thrifty (seed %i)', (seed) => {
		const triangles = (o: { children: unknown[] }) => (o.children[0] as Mesh).geometry.getAttribute('position').count / 3;
		expect(triangles(kit.rock({ w: 1.2, d: 1, h: 0.8, seed }))).toBeLessThan(700);
		expect(triangles(kit.rockPile({ w: 0.7, d: 0.7, h: 0.5, seed }))).toBeLessThan(700);
		expect(triangles(kit.stump({ seed }))).toBeLessThan(950);
		// Per metre of bank and of ditch, which rooms have a lot of.
		expect(triangles(kit.banks({ w: 1, d: 14, seed })) / 30).toBeLessThan(65);
		expect(triangles(kit.pit({ w: 19, d: 1.5, seed })) / 41).toBeLessThan(60);
	});
});

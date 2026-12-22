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

/** How far towards +z a mesh reaches on the line through (x, y): the face a viewer in front of it sees there. */
function frontAt(mesh: Mesh, x: number, y: number): number {
	const pos = mesh.geometry.getAttribute('position');
	const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
	let front = -Infinity;
	for (let i = 0; i < pos.count; i += 3) {
		a.fromBufferAttribute(pos, i);
		b.fromBufferAttribute(pos, i + 1);
		c.fromBufferAttribute(pos, i + 2);
		const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
		if (Math.abs(area) < 1e-9) continue;
		const u = ((b.x - x) * (c.y - y) - (b.y - y) * (c.x - x)) / area;
		const v = ((c.x - x) * (a.y - y) - (c.y - y) * (a.x - x)) / area;
		if (u >= 0 && v >= 0 && u + v <= 1) front = Math.max(front, a.z * u + b.z * v + c.z * (1 - u - v));
	}
	return front;
}

/** Points round a ring of radius `r` centred on (0, y). */
const ringAt = (r: number, y: number) => Array.from({ length: 12 }, (_, k) => [Math.sin((k / 12) * Math.PI * 2) * r, y + Math.cos((k / 12) * Math.PI * 2) * r] as const);

describe('what sits on the stones', () => {
	it.each(SEEDS)('keeps a waystone\'s face just behind its rune (seed %i)', (seed) => {
		// world/ hangs the rune ring at (0, 1.35), 0.31 to 0.38 out from the middle, 0.26 m across.
		const mesh = kit.standingStone({ w: 0.9, d: 0.7, h: 2.2, seed }).children[0] as Mesh;
		const front = Math.max(...ringAt(0.26, 1.35).map(([x, y]) => frontAt(mesh, x, y)));
		expect(front).toBeGreaterThan(0.24);
		expect(front).toBeLessThan(0.37);
	});

	it.each(SEEDS)('shows the seal\'s whole rune, set against the stone (seed %i)', (seed) => {
		const { group, glow } = kit.sealStone({ seed });
		const stone = group.children[0] as Mesh;
		const rune = glow.children[0] as Mesh;
		for (const [x, y] of [...ringAt(0.3, 0), ...ringAt(0.05, 0)]) {
			const proud = glow.position.z + frontAt(rune, x, y) - frontAt(stone, x, y + glow.position.y);
			expect(proud).toBeGreaterThan(0.03);
			expect(proud).toBeLessThan(0.12);
		}
	});

	it('gives each seal and shrine its own glow to pulse, over shared geometry', () => {
		for (const make of [kit.sealStone, kit.shrine]) {
			const [a, b] = [make({ seed: 5 }), make({ seed: 5 })];
			expect(a.glow.parent).toBe(a.group);
			expect(a.glow).not.toBe(b.glow);
			expect((a.glow.children[0] as Mesh).geometry).toBe((b.glow.children[0] as Mesh).geometry);
		}
	});

	it.each(SEEDS)('keeps standing stones within their footprint above knee height (seed %i)', (seed) => {
		// The collider is the footprint: solid stone past it, chest high, is stone the heir walks through.
		for (const [w, d, h] of [[0.9, 0.9, 3], [0.8, 0.8, 2.4], [0.8, 0.8, 2.2], [0.9, 0.7, 2.2]] as const) {
			const pos = (kit.standingStone({ w, d, h, seed }).children[0] as Mesh).geometry.getAttribute('position');
			let over = -Infinity;
			for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.5) over = Math.max(over, Math.abs(pos.getX(i)) - w / 2, Math.abs(pos.getZ(i)) - d / 2);
			expect(over).toBeLessThan(0.07);
		}
	});

	it.each([[10, 1, 0.9], [11, 0.5, 0.6], [0.6, 5.5, 0.9], [4, 0.5, 0.9], [0.5, 3, 0.9]])('lays long rubble (%d x %d x %d) as a row of stones, not one beam', (w, d, h) => {
		const pos = (kit.rockPile({ w, d, h, seed: 3 }).children[0] as Mesh).geometry.getAttribute('position');
		const [long, short] = [Math.max(w, d), Math.min(w, d)];
		let longest = 0;
		for (let i = 0; i < pos.count; i += 3) {
			const t = [0, 1, 2].map((k) => (w >= d ? pos.getX(i + k) : pos.getZ(i + k)));
			longest = Math.max(longest, Math.max(...t) - Math.min(...t));
		}
		expect(longest).toBeLessThan(short * 2);
		expect(longest).toBeLessThan(long / 2);
		expect(pos.count / 3).toBeLessThan(4000);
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

import { BoxGeometry, BufferGeometry, CatmullRomCurve3, IcosahedronGeometry, TubeGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { hull, type Point, tapered } from './shapes';

// Both helpers redo three's work faster; they must give exactly what three gives.

describe('creature shapes', () => {
	it.each<[string, Point[]]>([
		['two points', [[0, 0, 0], [0.1, 0.4, -0.2]]],
		['a bend', [[0, 0, 0], [0.3, 0.5, 0.1], [0.2, 1, 0.4]]],
		['a repeated point', [[0, 0, 0], [0.3, 0.5, 0.1], [0.3, 0.5, 0.1], [0, 1, 0]]],
		['a long curl', [[0, 0, 0], [0.2, 0.3, 0], [0.5, 0.4, 0.1], [0.6, 0.1, 0.3], [0.4, -0.1, 0.5]]],
	])("a tube through %s follows three's curve", (_name, points) => {
		const three = new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 6, 1, 6);
		// At radius 1 the taper only rounds, so the tube is three's own.
		const [a, b] = [tapered(points, 1, 1).getAttribute('position').array, three.getAttribute('position').array];
		expect(a).toHaveLength(b.length);
		a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 6));
	});

	it('an unpushed hull is the shape welded as three welds it', () => {
		const source = new IcosahedronGeometry(0.7, 3).translate(-0.2, 0.4, 0.1);
		const bare = new BufferGeometry().setAttribute('position', source.getAttribute('position'));
		const three = mergeVertices(bare, 1e-3);
		const ours = hull(source, 0);
		expect(ours.getAttribute('position').array).toEqual(three.getAttribute('position').array);
		expect([...ours.index!.array]).toEqual([...three.index!.array]);
	});

	it('a hull keeps one normal a corner, so a rim pushed further out has no gaps (#691)', () => {
		const n = hull(new BoxGeometry(2, 2, 2).toNonIndexed(), 0.1).getAttribute('normal');
		expect(n.count).toBe(8);
		// Out from each corner, not square to one of the three faces that meet there.
		for (let i = 0; i < n.count; i++) for (const v of [n.getX(i), n.getY(i), n.getZ(i)]) expect(Math.abs(v)).toBeGreaterThan(0.3);
	});
});

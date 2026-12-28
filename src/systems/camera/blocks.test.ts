import { BackSide, BoxGeometry, type BufferGeometry, DoubleSide, FrontSide, Mesh, MeshBasicMaterial, PlaneGeometry, Ray, Raycaster, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blocks } from './blocks';

/** The same numbers every run. */
const numbers = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Many small pieces joined into one mesh from one end to the other, as the kit builds a house, open ones among them. */
function house(indexed: boolean): BufferGeometry {
	const next = numbers(7);
	const parts = Array.from({ length: 120 }, (_, i) => {
		const g = i % 3 ? new BoxGeometry(0.6, 0.5, 0.3) : new PlaneGeometry(0.9, 0.9);
		return g.rotateY(next() * 6).translate(i / 20 - 3, next() * 3, next() * 4 - 2);
	});
	const whole = mergeGeometries(parts);
	return indexed ? whole : whole.toNonIndexed();
}

afterEach(() => void vi.restoreAllMocks());

describe('what stands on a line (#740)', () => {
	it.each([true, false])("answers as three's own raycast does, whichever side is drawn (indexed: %s)", (indexed) => {
		const next = numbers(11);
		const answers = { hit: 0, miss: 0 };
		for (const side of [FrontSide, BackSide, DoubleSide]) {
			const mesh = new Mesh(house(indexed), new MeshBasicMaterial({ side }));
			mesh.position.set(1, 0.2, -2);
			mesh.rotation.y = 0.7;
			mesh.scale.set(1.2, 0.9, 1.1);
			mesh.updateMatrixWorld();
			for (let i = 0; i < 400; i++) {
				const from = new Vector3(next() * 16 - 8, next() * 9, next() * 16 - 8);
				const to = new Vector3(next() * 8 - 3, next() * 3, next() * 6 - 5);
				const far = from.distanceTo(to) * next();
				const ray = new Raycaster(from, to.sub(from).normalize(), 0, far);
				const want = ray.intersectObject(mesh, false).length > 0;
				expect(blocks(ray, mesh), `side ${side} ray ${i}`).toBe(want);
				answers[want ? 'hit' : 'miss']++;
			}
		}
		expect(answers.hit).toBeGreaterThan(100);
		expect(answers.miss).toBeGreaterThan(100);
	});

	it('tests few of the triangles of a large mesh that the line only passes', () => {
		const geometry = house(true);
		const mesh = new Mesh(geometry, new MeshBasicMaterial());
		const triangles = geometry.index!.count / 3;
		const tested = vi.spyOn(Ray.prototype, 'intersectTriangle');
		const next = numbers(3);
		for (let i = 0; i < 50; i++) {
			const from = new Vector3(next() * 4 - 2, 8, 8);
			blocks(new Raycaster(from, new Vector3(next() * 6 - 3, next() * 3, 3).sub(from).normalize()), mesh);
		}
		expect(tested.mock.calls.length / 50).toBeLessThan(triangles / 8);
	});

	it('follows a shape that changes', () => {
		const geometry = house(true);
		const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
		const up = new Raycaster(new Vector3(0, -20, 0), new Vector3(0, 1, 0));
		const aside = new Raycaster(new Vector3(50, -20, 0), new Vector3(0, 1, 0));
		mesh.updateMatrixWorld();
		const before = blocks(up, mesh);
		expect(before).toBe(up.intersectObject(mesh, false).length > 0);
		geometry.translate(50, 0, 0);
		expect(blocks(aside, mesh)).toBe(before);
		expect(blocks(up, mesh)).toBe(false);
	});
});

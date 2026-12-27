import { describe, expect, it } from 'vitest';
import { type InstancedMesh, Matrix4, Vector3 } from 'three';
import { createBloom } from './bloom';

const make = (allows = (_x: number, _z: number) => true) => createBloom({ radius: 6, count: 80, clear: 1.5, colours: [0xffffff], allows });

function flowers(bloom: ReturnType<typeof make>): { r: number; x: number; size: number }[] {
	const mesh = bloom.group.children[0] as InstancedMesh;
	return Array.from({ length: mesh.count }, (_, i) => {
		const m = new Matrix4();
		mesh.getMatrixAt(i, m);
		const at = new Vector3().setFromMatrixPosition(m);
		return { r: Math.hypot(at.x, at.z), x: at.x, size: m.getMaxScaleOnAxis() };
	});
}

describe('createBloom (#637)', () => {
	it('opens from the middle outwards', () => {
		const bloom = make();
		bloom.animate(0, 0);
		expect(flowers(bloom).every((f) => f.size === 0)).toBe(true);
		bloom.animate(3.5, 0);
		const half = flowers(bloom);
		expect(half.filter((f) => f.r < 2).every((f) => f.size > 0.5)).toBe(true);
		expect(half.filter((f) => f.r > 3.5).every((f) => f.size === 0)).toBe(true);
		bloom.animate(99, 0);
		expect(flowers(bloom).every((f) => f.size > 0.5)).toBe(true);
		bloom.dispose();
	});

	it('keeps clear of the middle and of ground it may not use', () => {
		const bloom = make((x) => x > 0);
		bloom.animate(99, 0);
		const all = flowers(bloom);
		expect(all.length).toBeGreaterThan(10);
		expect(all.every((f) => f.x > 0 && f.r >= 1.5)).toBe(true);
		bloom.dispose();
	});

	it('moves to new ground with the mesh and material it has, so nothing is built at the fall', () => {
		const bloom = make();
		const mesh = bloom.group.children[0] as InstancedMesh;
		const { material, geometry } = mesh;
		bloom.plant((x) => x < 0);
		bloom.animate(99, 0);
		expect(bloom.group.children).toEqual([mesh]);
		expect(mesh.material).toBe(material);
		expect(mesh.geometry).toBe(geometry);
		expect(flowers(bloom).every((f) => f.x < 0)).toBe(true);
		bloom.dispose();
	});
});

import { Box3, type BufferAttribute, type BufferGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { findCoplanar } from '../coplanar';
import { fisherChild } from './children';
import { woodcutter } from './grownups';
import { VILLAGER_ROLES, villagerMaterial, villagerModel } from './index';

const LOOKS: [string, BufferGeometry][] = [...VILLAGER_ROLES.map((role): [string, BufferGeometry] => [role, villagerModel(role)]), ['second woodcutter', villagerModel('woodcutter', true)]];
const box = (g: BufferGeometry): Box3 => new Box3().setFromBufferAttribute(g.getAttribute('position') as BufferAttribute);

describe('villager models', () => {
	it.each(LOOKS)('%s is detailed, within its budget and footprint', (_name, g) => {
		const triangles = g.getAttribute('position').count / 3;
		expect(triangles).toBeGreaterThan(1500);
		expect(triangles).toBeLessThan(3700);
		expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true);
		const b = box(g);
		// Nothing they hold reaches far past the 0.35 m they stand on. Legs stretched out in front do.
		expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)).toBeLessThan(_name === 'traveller-hurt' ? 0.8 : 0.65);
	});

	it.each(LOOKS)('%s has no faces fighting over a plane', (name, g) => {
		const mesh = new Mesh(g, villagerMaterial());
		mesh.name = name;
		expect(findCoplanar(mesh, { minArea: 2e-4 })).toEqual([]);
	});

	it('is the same every time, and shared by everyone who wears it', () => {
		for (const make of [woodcutter, fisherChild]) expect(Array.from(make().getAttribute('position').array)).toEqual(Array.from(make().getAttribute('position').array));
		expect(villagerModel('miller')).toBe(villagerModel('miller'));
		expect(villagerModel('woodcutter', true)).not.toBe(villagerModel('woodcutter'));
		expect(villagerModel('nobody')).toBe(villagerModel('elder'));
	});
});

import * as art from '@art/kit/river/ebb/index';
import type { Mesh } from 'three';
import { expect, it } from 'vitest';
import { ebbFirsts } from './stage';

it('has something to draw in every piece whose shader is built ahead, or its first draw would still be to come', () => {
	const meshes: Mesh[] = [];
	for (const piece of ebbFirsts(art)) piece.traverse((o) => 'material' in o && meshes.push(o as Mesh));
	expect(meshes.length).toBeGreaterThan(3);
	for (const { name, geometry } of meshes) expect((geometry.index ?? geometry.getAttribute('position')).count, name).toBeGreaterThan(2);
});

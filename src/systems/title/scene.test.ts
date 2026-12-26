import { lookFor } from '@art/heir/look';
import { Box3, type SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildTitleStage, MAX_WALKERS } from './scene';

const family = (n: number) => Array.from({ length: n }, (_, i) => lookFor(7, i + 1, (['adult', 'old', 'young'] as const)[i % 3]!));

/** Each walker's left, right, bottom and top on screen, as shares of the window from its middle: -1 and 1 are the edges. */
function onScreen(count: number, width: number, height: number, covered: number, seconds: number) {
	const stage = buildTitleStage(family(count));
	stage.fit(width, height, covered);
	for (let i = 0; i < seconds * 10; i++) stage.update(0.1);
	stage.scene.updateMatrixWorld(true);
	stage.camera.updateMatrixWorld(true);
	const boxes: Box3[] = [];
	stage.scene.traverse((o) => {
		if (!(o as SkinnedMesh).isSkinnedMesh) return;
		const mesh = o as SkinnedMesh;
		const box = new Box3();
		const v = new Vector3();
		for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).project(stage.camera));
		boxes.push(box);
	});
	stage.dispose();
	return boxes;
}

describe('the family on the title', () => {
	for (const [name, width, height, covered] of [
		['a desktop', 1280, 720, 130],
		['a large desktop', 1920, 1080, 130],
		['a laptop at 200% text', 1280, 720, 260],
		['an iPad', 1180, 820, 130],
		['a phone', 844, 390, 100],
		['the smallest phone', 568, 320, 100],
		['a square window', 800, 800, 160],
		['a tall window', 800, 1100, 160],
	] as const) {
		it(`shows all six whole on ${name}`, () => {
			for (const seconds of [0, 0.4, 0.8]) {
				const boxes = onScreen(MAX_WALKERS, width, height, covered, seconds);
				expect(boxes).toHaveLength(MAX_WALKERS);
				for (const [i, box] of boxes.entries()) {
					expect(box.min.x, `walker ${i} left`).toBeGreaterThan(-0.99);
					expect(box.max.x, `walker ${i} right`).toBeLessThan(0.99);
					expect(box.max.y, `walker ${i} top`).toBeLessThan(0.99);
					expect(box.min.y, `walker ${i} feet above the band`).toBeGreaterThan(-1 + (2 * covered) / height);
				}
			}
		});
	}

	it('frees each walker\'s bones as well as its shape', () => {
		const stage = buildTitleStage(family(2));
		const meshes: SkinnedMesh[] = [];
		stage.scene.traverse((o) => void ((o as SkinnedMesh).isSkinnedMesh && meshes.push(o as SkinnedMesh)));
		for (const mesh of meshes) mesh.skeleton.computeBoneTexture();
		stage.dispose();
		expect(meshes.map((mesh) => mesh.skeleton.boneTexture)).toEqual([null, null]);
	});
});

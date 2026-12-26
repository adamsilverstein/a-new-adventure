import { lookFor } from '@art/heir/look';
import { Box3, type Mesh, type Object3D, type SkinnedMesh, Vector3 } from 'three';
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

	/** What a window of this size shows of the parts a tall one changes, in shares of the window from its middle. */
	const framed = (width: number, height: number, covered: number, count = MAX_WALKERS) => {
		const stage = buildTitleStage(family(count));
		stage.fit(width, height, covered);
		stage.scene.updateMatrixWorld(true);
		stage.camera.updateMatrixWorld(true);
		const keep = stage.scene.getObjectByName('title:keep')!;
		const spire = new Vector3(0, 18.4, 0).applyMatrix4(keep.matrixWorld).project(stage.camera);
		const found = { high: stage.scene.getObjectByName('title:high-sky')!.visible, rock: stage.scene.getObjectByName('title:crag')!.visible, castle: keep.position.y, scale: keep.scale.x, spire, offset: stage.camera.view!.offsetY };
		stage.dispose();
		return found;
	};

	it('climbs into a tall window, with the family still at its foot', () => {
		for (const [width, height, covered] of [[800, 1100, 80], [500, 900, 140], [390, 844, 190]] as const) {
			const { high, rock, spire } = framed(width, height, covered);
			expect([high, rock]).toEqual([true, true]);
			// The spire is well up the sky, and clear of the lettering in the top tenth.
			expect(spire.y).toBeGreaterThan(0.35);
			expect(spire.y).toBeLessThan(0.8);
			const feet = Math.min(...onScreen(MAX_WALKERS, width, height, covered, 0).map((box) => box.min.y));
			const band = -1 + (2 * covered) / height;
			expect(feet - band, `bare earth under the feet at ${width}x${height}`).toBeLessThan(0.3);
		}
	});

	it('steps the crag down beside the sun, and leaves most of the sun to be seen', () => {
		for (const [width, height, covered] of [[800, 1100, 80], [820, 1180, 72]] as const) {
			const stage = buildTitleStage(family(5));
			stage.fit(width, height, covered);
			stage.scene.updateMatrixWorld(true);
			stage.camera.updateMatrixWorld(true);
			const left = (o: Object3D) => {
				const v = new Vector3();
				const at = (o as Mesh).geometry.getAttribute('position');
				return Math.min(...Array.from({ length: at.count }, (_, i) => v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(stage.camera).x));
			};
			const rock = left(stage.scene.getObjectByName('title:rock')!);
			const ledges = stage.scene.getObjectsByProperty('name', 'title:ledge').map(left);
			expect(ledges).toHaveLength(3);
			expect(ledges[0]).toBeLessThan(rock);
			expect(ledges[1]).toBeLessThan(ledges[0]!);
			const sun = stage.scene.getObjectByName('title:sun')!.getWorldPosition(new Vector3()).project(stage.camera);
			expect(sun.x, `the sun's middle at ${width}x${height}`).toBeLessThan(ledges[1]!);
			stage.dispose();
		}
	});

	it('leaves every wider window as it was', () => {
		for (const [width, height, covered] of [[1280, 720, 130], [1920, 1080, 130], [1180, 820, 130], [844, 390, 100], [568, 320, 100], [800, 800, 160]] as const) {
			expect(framed(width, height, covered)).toMatchObject({ high: false, rock: false, castle: expect.closeTo(0, 6), scale: 0.74, offset: expect.closeTo(0, 6) });
		}
	});

	it('frees each walker\'s bones as well as its shape', () => {
		const stage = buildTitleStage(family(2));
		const meshes: SkinnedMesh[] = [];
		stage.scene.traverse((o) => void ((o as SkinnedMesh).isSkinnedMesh && meshes.push(o as SkinnedMesh)));
		for (const mesh of meshes) mesh.skeleton.computeBoneTexture();
		stage.dispose();
		expect(meshes.map((mesh) => mesh.skeleton.boneTexture)).toEqual([null, null]);
	});
});

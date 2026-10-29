import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Sprite, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Cutaway } from './cutaway';

function setup() {
	const scene = new Scene();
	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 13, 10);
	camera.lookAt(0, 0, 0);
	const shared = new MeshStandardMaterial();
	const wall = new Mesh(new BoxGeometry(6, 4, 0.5), shared);
	wall.position.set(0, 2, 2);
	const other = new Mesh(new BoxGeometry(6, 4, 0.5), shared);
	other.position.set(20, 2, 0);
	const heir = new Group();
	heir.add(new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial()));
	scene.add(wall, other, heir);
	const targets = [new Vector3(0, 0.9, 0), new Vector3(0, 1.6, 0)];
	return { scene, camera, wall, other, heir, shared, targets };
}

describe('Cutaway', () => {
	it('fades a wall between camera and heir without touching the shared material', () => {
		const { scene, camera, wall, other, heir, shared, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(1);
		expect(wall.material).not.toBe(shared);
		expect((wall.material as MeshStandardMaterial).opacity).toBeLessThan(0.5);
		expect(other.material).toBe(shared);
		expect(shared.transparent).toBe(false);
	});

	it('restores the wall shortly after it stops occluding', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		wall.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.1);
		expect(cut.count).toBe(1);
		cut.update(scene, camera, targets, heir, 0.2);
		expect(cut.count).toBe(0);
		expect(wall.material).toBe(shared);
	});

	it('honours noCutaway and never cuts the heir', () => {
		const { scene, camera, wall, heir, targets } = setup();
		wall.userData.noCutaway = true;
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(0);
	});

	it('tolerates sprites in the line of sight', () => {
		const { scene, camera, heir, targets } = setup();
		const label = new Sprite();
		label.position.set(0, 4, 4);
		label.scale.setScalar(3);
		scene.add(label);
		const cut = new Cutaway();
		expect(() => cut.update(scene, camera, targets, heir, 1 / 60)).not.toThrow();
	});

	it('never cuts particles or small debris in the line of sight', () => {
		const { scene, camera, wall, heir, targets } = setup();
		wall.removeFromParent();
		const sparks = new InstancedMesh(new BoxGeometry(3, 3, 3), new MeshStandardMaterial(), 4);
		sparks.position.set(0, 4, 4);
		const shard = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshStandardMaterial());
		shard.position.set(0, 3.2, 2.5);
		scene.add(sparks, shard);
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(0);
	});
});

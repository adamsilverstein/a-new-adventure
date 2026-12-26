import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, Sprite, Vector3 } from 'three';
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

	it('keeps a figure outline at full strength and draws the heir over the figure (#612)', () => {
		const { scene, camera, wall, heir, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const line = new MeshBasicMaterial({ color: 0x7fd8ff });
		const rim = new Mesh(new BoxGeometry(6.1, 4.1, 0.6), line);
		rim.position.copy(wall.position);
		rim.userData.cutawayRim = true;
		figure.add(wall, rim);
		scene.add(figure);
		const skin = (heir.children[0] as Mesh).material as MeshStandardMaterial;
		skin.polygonOffsetUnits = -1;
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect((rim.material as MeshBasicMaterial).opacity).toBe(1);
		expect((wall.material as MeshStandardMaterial).opacity).toBeLessThan(0.7);
		expect(skin.polygonOffset).toBe(true);
		const lifted = skin.polygonOffsetUnits;
		expect(lifted).toBeLessThan(-10000);
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(skin.polygonOffsetUnits).toBe(lifted);
		figure.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.3);
		expect(rim.material).toBe(line);
		expect(skin.polygonOffset).toBe(false);
		expect(skin.polygonOffsetUnits).toBe(-1);
	});

	it('leaves the heir alone when only scenery is cut', () => {
		const { scene, camera, heir, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(1);
		expect(((heir.children[0] as Mesh).material as MeshStandardMaterial).polygonOffset).toBe(false);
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

	it('fades a figure whole when any part of it is in the way, and brings it all back', () => {
		const { scene, camera, wall, other, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const hand = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), shared);
		const hidden = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), shared);
		hidden.visible = false;
		figure.add(wall, hand, hidden);
		scene.add(figure);
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		for (const m of [wall, hand]) expect((m.material as MeshStandardMaterial).transparent).toBe(true);
		for (const m of [hidden, other]) expect(m.material).toBe(shared);
		wall.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.3);
		for (const m of [wall, hand]) expect(m.material).toBe(shared);
	});

	it('leaves a cut figure a little more solid than cut scenery, even on a shared material', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const body = new Mesh(wall.geometry, shared);
		body.position.copy(wall.position);
		figure.add(body);
		scene.add(figure);
		new Cutaway().update(scene, camera, targets, heir, 1 / 60);
		expect((wall.material as MeshStandardMaterial).opacity).toBe(0.22);
		expect((body.material as MeshStandardMaterial).opacity).toBe(0.6);
	});

	it('keeps a cut copy glowing as its original does', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const cut = new Cutaway();
		for (const [hex, intensity] of [[0x000000, 1], [0xff2a1a, 0.6], [0x000000, 1]] as const) {
			shared.emissive.setHex(hex);
			shared.emissiveIntensity = intensity;
			cut.update(scene, camera, targets, heir, 1 / 60);
			const copy = wall.material as MeshStandardMaterial;
			expect(copy).not.toBe(shared);
			expect([copy.emissive.getHex(), copy.emissiveIntensity]).toEqual([hex, intensity]);
		}
	});

	it('raises the glow of a cut figure by what its fade takes away, so a red tell still reads', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		figure.add(wall);
		scene.add(figure);
		const cut = new Cutaway();
		for (const intensity of [0.5, 0.2]) {
			shared.emissive.setHex(0xff2a1a);
			shared.emissiveIntensity = intensity;
			cut.update(scene, camera, targets, heir, 1 / 60);
			const copy = wall.material as MeshStandardMaterial;
			expect(copy.emissive.getHex()).toBe(0xff2a1a);
			expect(copy.emissiveIntensity * copy.opacity).toBeCloseTo(intensity);
			expect(shared.emissiveIntensity).toBe(intensity);
		}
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

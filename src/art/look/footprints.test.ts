import type { InstancedMesh, Object3D} from 'three';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FOOTPRINT, Footprints, printOf } from './footprints';

const thing = (w: number, h: number, d: number, x = 0, z = 0): Mesh => {
	const m = new Mesh(new BoxGeometry(w, h, d).translate(0, h / 2, 0), new MeshBasicMaterial());
	m.castShadow = true;
	m.position.set(x, 0, z);
	return m;
};
const room = (...things: Object3D[]): Scene => {
	const scene = new Scene();
	const g = new Group();
	g.name = 'room:test';
	g.add(...things);
	scene.add(g);
	return scene;
};
const drawn = (scene: Scene) => {
	const mesh = scene.getObjectByName('footprints') as InstancedMesh;
	const m = new Matrix4();
	return Array.from({ length: mesh.visible ? mesh.count : 0 }, (_, i) => {
		mesh.getMatrixAt(i, m);
		return { at: new Vector3().setFromMatrixPosition(m), size: new Vector3().setFromMatrixScale(m) };
	});
};

describe('round shadows for the last quality step (#668)', () => {
	it('puts one under a tree, and none under the ground, a wall or something in the air', () => {
		expect(printOf(thing(2, 3, 2))).toMatchObject({ w: 1.1, d: 1.1 });
		expect(printOf(thing(2, 0.1, 2))).toBeNull();
		expect(printOf(thing(20, 3, 2))).toBeNull();
		const high = thing(2, 1, 2);
		high.position.y = 2;
		high.updateMatrixWorld();
		expect(printOf(high)).toBeNull();
	});

	it('follows a marked figure, and leaves one that falls into a hole', () => {
		const scene = room(thing(2, 3, 2, 5, 5));
		const heir = new Group();
		heir.userData[FOOTPRINT] = 0.5;
		heir.add(thing(1, 2, 1));
		scene.add(heir);
		const prints = new Footprints(scene);
		prints.update(1, 1 / 60);
		// The heir's, and two for the tree: the inner one makes its middle darker.
		expect(drawn(scene)).toHaveLength(3);
		heir.position.set(3, 0, -2);
		prints.update(1, 1 / 60);
		expect(drawn(scene)[0]!.at).toMatchObject({ x: 3, z: -2 });
		heir.position.y = -1;
		prints.update(1, 1 / 60);
		expect(drawn(scene)).toHaveLength(2);
	});

	it('is drawn at no size for its first frames, then not at all while the sun casts shadows', () => {
		const scene = room(thing(2, 3, 2));
		const prints = new Footprints(scene);
		prints.update(0, 1 / 60);
		expect(drawn(scene).map((p) => p.size.length())).toEqual([0]);
		prints.update(0, 1 / 60);
		prints.update(0, 1 / 60);
		expect(drawn(scene)).toEqual([]);
		prints.update(0.5, 1 / 60);
		expect(drawn(scene)).toHaveLength(2);
		prints.update(0, 1 / 60);
		expect(drawn(scene)).toEqual([]);
	});
});

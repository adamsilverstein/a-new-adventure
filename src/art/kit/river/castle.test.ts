import { Box3, Color, type Mesh, type MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { castleCard } from './castle';

describe('the castle over its gate (#835)', () => {
	const castle = castleCard(5.8);
	const card = castle.group.getObjectByName('castle:card') as Mesh;

	it('stands whole in the picture as an heir walks in, its highest spire near the top of it', () => {
		// The river seal's own framing: 28 degrees, 20 m from the middle of the room. The card stands at z -7.8.
		const camera = new PerspectiveCamera(40, 844 / 390, 0.1, 200);
		const p = (28 * Math.PI) / 180;
		camera.position.set(0, 20 * Math.sin(p), 20 * Math.cos(p));
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld(true);
		const top = new Box3().setFromObject(card).max.y;
		const { y } = new Vector3(0, top, -7.8).project(camera);
		expect(y).toBeLessThan(0.99);
		expect(y).toBeGreaterThan(0.9);
	});

	it('takes on the air it stands in, the far walls more than the gate, and keeps its windows', () => {
		const colour = card.geometry.getAttribute('color');
		const read = () => Array.from({ length: colour.count }, (_, i) => new Color(colour.getX(i), colour.getY(i), colour.getZ(i)));
		castle.tint(new Color(0, 0, 0), new Color(1, 1, 1));
		const night = read();
		castle.tint(new Color(1, 0, 0), new Color(1, 1, 1));
		const red = read();
		const moved = red.map((c, i) => c.r - night[i]!.r);
		expect(Math.max(...moved)).toBeGreaterThan(0.4);
		expect(Math.max(...moved)).toBeLessThan(0.75);
		expect(moved.filter((d) => d === 0).length).toBeGreaterThan(9 * 6);
	});

	it('costs two draws and stays out of the mist', () => {
		const meshes = castle.group.children as Mesh[];
		expect(meshes).toHaveLength(2);
		for (const m of meshes) expect((m.material as MeshBasicMaterial).fog).toBe(false);
	});
});

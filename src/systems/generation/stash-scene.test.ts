import { describe, expect, it } from 'vitest';
import { lookFor } from '@art/index';
import { Light, Mesh, Scene, Vector3 } from 'three';
import { buildAncestorFigure, createStashLight, StashScene } from './stash-scene';

describe('the grandfather flicker', () => {
	it('keeps the family colours: no tint, only a faint warm glow (#173)', () => {
		const ghost = buildAncestorFigure(lookFor(1, 1, 'old'));
		const [m] = ghost.materials;
		expect(m!.color.getHex()).toBe(0xffffff);
		expect(m!.vertexColors).toBe(true);
		const { r, g, b } = m!.emissive;
		expect(b).toBeLessThanOrEqual(r);
		expect(Math.max(r, g, b)).toBeLessThan(0.2);
		ghost.dispose();
	});
});

describe('the stash lid', () => {
	it('leaves the shadow to the chest under it, saving a draw call', () => {
		const scene = new Scene();
		new StashScene(scene, { id: 'stash', kind: 'stash-chest', x: 0, z: 0 }, createStashLight(scene));
		const lid = scene.getObjectByName('kit:stash-lid')!;
		const casting: string[] = [];
		let meshes = 0;
		lid.traverse((o) => {
			if (o instanceof Mesh) meshes++;
			if (o.castShadow) casting.push(o.name);
		});
		expect(meshes).toBeGreaterThan(0);
		expect(casting).toEqual([]);
	});
});

describe('the stash light', () => {
	it('is in the scene throughout, so coming to the shrine rebuilds no shader, and shines only for a stash', () => {
		const scene = new Scene();
		const light = createStashLight(scene);
		const lights = () => {
			let n = 0;
			scene.traverseVisible((o) => void (o instanceof Light && n++));
			return n;
		};
		expect(lights()).toBe(1);
		const stash = new StashScene(scene, { id: 'stash', kind: 'stash-chest', x: 3, z: -2, rotation: Math.PI / 2 }, light);
		expect(lights()).toBe(1);
		// In front of a chest that is turned to face along x.
		expect(light.getWorldPosition(new Vector3()).distanceTo(new Vector3(3.4, 1.1, -2))).toBeLessThan(1e-6);
		stash.status = 'locked';
		stash.idle(1);
		expect(light.intensity).toBe(0);
		stash.status = 'ready';
		stash.idle(1);
		expect(light.intensity).toBeGreaterThan(0.5);
		stash.dispose();
		expect(lights()).toBe(1);
		expect(light.intensity).toBe(0);
	});
});

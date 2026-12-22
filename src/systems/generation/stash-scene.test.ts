import { describe, expect, it } from 'vitest';
import { lookFor } from '@art/index';
import { Mesh, Scene } from 'three';
import { buildAncestorFigure, StashScene } from './stash-scene';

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
		new StashScene(scene, { id: 'stash', kind: 'stash-chest', x: 0, z: 0 });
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

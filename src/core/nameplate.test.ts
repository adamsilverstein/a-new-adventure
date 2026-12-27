import { Object3D, PerspectiveCamera } from 'three';
import { afterEach, expect, it } from 'vitest';
import { nameplate, nameplateBox } from './nameplate';

afterEach(() => {
	nameplate.shown = null;
});

it('gives the box a name covers on screen, and none while no name shows or it is behind the camera (#638)', () => {
	const camera = new PerspectiveCamera(90, 1);
	camera.position.z = 10;
	camera.updateMatrixWorld();
	expect(nameplateBox(camera)).toBeNull();
	const name = new Object3D();
	name.scale.set(4, 2, 1);
	name.position.set(5, 0, 0);
	nameplate.shown = name;
	const box = nameplateBox(camera)!;
	expect([box.x0, box.x1, box.y0, box.y1].map((v) => +v.toFixed(3))).toEqual([0.3, 0.7, -0.1, 0.1]);
	name.position.z = 12;
	expect(nameplateBox(camera)).toBeNull();
});

import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { uprightRoll } from './upright';

/** The game's rig: 52 degrees down, 16.5 m back, 40 degree fov, 16:9. */
function rigCamera(): PerspectiveCamera {
	const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	const p = (52 * Math.PI) / 180;
	cam.position.set(0, 16.5 * Math.sin(p), 16.5 * Math.cos(p));
	cam.lookAt(0, 0, 0);
	cam.updateMatrixWorld();
	return cam;
}

/** Screen lean of the figure once rolled. */
function leanAfter(cam: PerspectiveCamera, at: Vector3, roll: number): number {
	const f = at.clone().project(cam);
	const h = new Vector3(at.x - Math.sin(roll) * 1.8, at.y + Math.cos(roll) * 1.8, at.z).project(cam);
	return Math.atan2((h.x - f.x) * (16 / 9), h.y - f.y);
}

describe('uprightRoll (#208)', () => {
	it('leaves a heir in the middle of the view alone', () => {
		expect(uprightRoll(rigCamera(), 16 / 9, new Vector3(0, 0, 0))).toBeCloseTo(0, 3);
	});

	it('stands a heir at the side of the view upright on screen', () => {
		const cam = rigCamera();
		for (const at of [new Vector3(-8.5, 0, -2), new Vector3(9, 0, 3), new Vector3(-6, 0, -6)]) {
			// Unrolled, verticals out here splay by tens of degrees.
			expect(Math.abs(leanAfter(cam, at, 0))).toBeGreaterThan(0.2);
			const roll = uprightRoll(cam, 16 / 9, at);
			expect(Math.abs(leanAfter(cam, at, roll))).toBeLessThan(0.03);
			// Rolled towards the middle of the view, as the splay is away from it.
			expect(Math.sign(roll)).toBe(Math.sign(at.x));
		}
	});
});

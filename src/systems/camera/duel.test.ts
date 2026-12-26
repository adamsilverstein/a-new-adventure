import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { gamePose, posePosition } from './cinematic';
import { frameDuel, WIDEST } from './duel';
import { RIG } from './framing';

const stag = { height: 3.9, half: 1.4 };
const ASPECTS = [
	['desktop', 16 / 9],
	['phone', 844 / 390],
] as const;

/** Where a point lands on the screen, -1 to 1, with the camera the framing asks for. */
function onScreen(view: { x: number; z: number; distance: number }, aspect: number, at: Vector3): Vector3 {
	const camera = new PerspectiveCamera(RIG.fovDeg, aspect, 0.1, 200);
	const p = posePosition(gamePose({ x: view.x, y: 0, z: view.z }, view.distance));
	camera.position.set(p.x, p.y, p.z);
	camera.lookAt(view.x, 0, view.z);
	camera.updateMatrixWorld(true);
	return at.clone().project(camera);
}

describe('the framing of a fight with a guardian (#635)', () => {
	it.each(ASPECTS)('has the whole of it and the heir on a %s as the fight begins, and wherever it circles', (_, aspect) => {
		// The stag at the middle of its glade and the heir in from the south door; then all round it.
		const pairs = [{ heir: { x: 0, z: 10 }, foe: { x: 0, z: 0 } }];
		for (let a = 0; a < Math.PI * 2; a += 0.3) pairs.push({ heir: { x: 0, z: 0 }, foe: { x: Math.sin(a) * 6, z: Math.cos(a) * 6 } });
		for (const { heir, foe } of pairs) {
			const view = frameDuel(heir, heir, { ...foe, ...stag }, RIG, aspect);
			for (const p of [new Vector3(foe.x, 0, foe.z), new Vector3(foe.x - stag.half, stag.height, foe.z), new Vector3(foe.x + stag.half, stag.height, foe.z), new Vector3(heir.x, 0, heir.z), new Vector3(heir.x, 1.7, heir.z)]) {
				const s = onScreen(view, aspect, p);
				expect(Math.abs(s.x), JSON.stringify({ heir, foe, p })).toBeLessThan(0.95);
				expect(Math.abs(s.y), JSON.stringify({ heir, foe, p })).toBeLessThan(0.9);
			}
		}
	});

	it('leaves the camera alone while both are in the picture already', () => {
		expect(frameDuel({ x: 1, z: 2 }, { x: 1, z: 2 }, { x: 2, z: 0, ...stag }, RIG, 16 / 9)).toEqual({ x: 1, z: 2, distance: RIG.distance });
	});

	it('keeps the heir when they are too far apart for both', () => {
		const heir = { x: 0, z: 20 };
		const view = frameDuel(heir, heir, { x: 0, z: -5, ...stag }, RIG, 16 / 9);
		expect(view.distance).toBeCloseTo(RIG.distance * WIDEST);
		expect(onScreen(view, 16 / 9, new Vector3(0, 0, 20)).y).toBeGreaterThan(-0.9);
	});
});

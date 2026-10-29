import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { pointerOnGround } from './aim';

describe('pointerOnGround', () => {
	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 13, 10);
	camera.lookAt(0, 0, 0);

	it('maps the screen centre to the look-at point', () => {
		const p = pointerOnGround(camera, { x: 0, y: 0 })!;
		expect(p.x).toBeCloseTo(0);
		expect(p.z).toBeCloseTo(0);
	});

	it('maps screen right to +x and screen up to -z (away from the camera)', () => {
		expect(pointerOnGround(camera, { x: 0.5, y: 0 })!.x).toBeGreaterThan(0);
		expect(pointerOnGround(camera, { x: 0, y: 0.5 })!.z).toBeLessThan(0);
	});

	it('returns null above the horizon', () => {
		expect(pointerOnGround(camera, { x: 0, y: 50 })).toBeNull();
	});
});

import type { Vec2 } from '@core/types';
import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';

const ray = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();

/** Where the pointer (normalised device coords) meets the plane y = `height`, or null if it misses. */
export function pointerOnGround(camera: Camera, pointer: { x: number; y: number }, height = 0): Vec2 | null {
	camera.updateMatrixWorld();
	ray.setFromCamera(ndc.set(pointer.x, pointer.y), camera);
	const plane = new Plane(new Vector3(0, 1, 0), -height);
	return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
}

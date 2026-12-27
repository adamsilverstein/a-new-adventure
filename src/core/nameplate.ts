import { type Camera, type Object3D, Vector3 } from 'three';

/**
 * The name showing over an enemy's head, if any. In core because enemies/ puts it up and world/, whose door
 * arrows give way to it, can't import enemies/.
 */
export const nameplate: { shown: Object3D | null } = { shown: null };

const at = new Vector3();
const size = new Vector3();

/** Where a name, the one showing unless given, is on screen, normalised. Null when none shows. */
export function nameplateBox(camera: Camera, name: Object3D | null = nameplate.shown): { x0: number; x1: number; y0: number; y1: number } | null {
	if (!name) return null;
	name.getWorldScale(size);
	const depth = -name.getWorldPosition(at).applyMatrix4(camera.matrixWorldInverse).z;
	if (depth <= 0) return null;
	const [w, , , , , h] = camera.projectionMatrix.elements as unknown as [number, number, number, number, number, number];
	at.applyMatrix4(camera.projectionMatrix);
	const halfW = (w * size.x) / 2 / depth;
	const halfH = (h * size.y) / 2 / depth;
	return { x0: at.x - halfW, x1: at.x + halfW, y0: at.y - halfH, y1: at.y + halfH };
}

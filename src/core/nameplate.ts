import { type Camera, type Object3D, Vector3 } from 'three';

/**
 * The name showing over an enemy's head, if any. In core because enemies/ puts it up and world/, whose door
 * arrows give way to it, can't import enemies/.
 */
export const nameplate: { shown: Object3D | null } = { shown: null };

interface ScreenBox {
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}

const at = new Vector3();
const size = new Vector3();

/** Where someone standing at `foot`, `half` metres to each side and `height` tall, is on screen, normalised. Null behind the camera. */
export function screenBoxOf(camera: Camera, foot: { x: number; z: number }, half: number, height: number): ScreenBox | null {
	const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
	for (const y of [0, height]) {
		for (const side of [-half, half]) {
			at.set(foot.x + side, y, foot.z).project(camera);
			if (at.z > 1) return null;
			box.x0 = Math.min(box.x0, at.x);
			box.x1 = Math.max(box.x1, at.x);
			box.y0 = Math.min(box.y0, at.y);
			box.y1 = Math.max(box.y1, at.y);
		}
	}
	return box;
}

/** Where a name, the one showing unless given, is on screen, normalised. Null when none shows. */
export function nameplateBox(camera: Camera, name: Object3D | null = nameplate.shown): ScreenBox | null {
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

import { type Camera, type Object3D, Vector3 } from 'three';

/** The heir's box on screen: this tall from the feet, this wide either side. Generous, so the hair and sword stay clear too. */
const HEIR_HEIGHT = 2.3;
const HEIR_HALF_WIDTH = 0.55;
/** Floor in front of the feet (towards the camera) counted as the heir's: its shadow and stance. */
const HEIR_FRONT = 0.4;
/** Clear space left between a moved caption and the heir, in normalised screen units. */
const GAP = 0.02;

const base = new Vector3();
const right = new Vector3();
const up = new Vector3();
const a = new Vector3();
const b = new Vector3();

/** Normalised screen x and y of `p`. */
const ndc = (p: Vector3, camera: Camera) => p.project(camera);

/**
 * Put a door tell's caption at `home` (its parent's local space), moved up or down the screen
 * just far enough that it doesn't cover the heir, the shorter way (#210). The caption is a
 * camera-facing sprite, so it moves along the camera's up axis and stays the same size.
 */
export function placeClearOfHeir(caption: Object3D, home: Vector3, heir: { x: number; z: number } | null, camera: Camera): void {
	caption.position.copy(home);
	if (!heir || !caption.parent) return;
	caption.parent.updateWorldMatrix(true, false);
	caption.parent.localToWorld(base.copy(home));
	right.setFromMatrixColumn(camera.matrixWorld, 0);
	up.setFromMatrixColumn(camera.matrixWorld, 1);
	const c = ndc(a.copy(base), camera);
	if (c.z > 1) return;
	const cx = c.x;
	const cy = c.y;
	// Screen units per metre up and across, at the caption.
	const perUp = ndc(b.copy(base).add(up), camera).y - cy;
	const perRight = ndc(b.copy(base).add(right), camera).x - cx;
	if (perUp <= 0 || perRight <= 0) return;
	const halfW = (caption.scale.x / 2) * perRight;
	const halfH = (caption.scale.y / 2) * perUp;
	// The heir as drawn: upright on screen (player/upright.ts) over its feet, plus a little floor in front.
	const fx = ndc(a.set(heir.x, 0, heir.z), camera).x;
	const y1 = ndc(a.set(heir.x, HEIR_HEIGHT, heir.z), camera).y;
	const y0 = ndc(a.set(heir.x, 0, heir.z + HEIR_FRONT), camera).y;
	const halfHeir = Math.abs(ndc(a.set(heir.x, 0, heir.z).addScaledVector(right, HEIR_HALF_WIDTH), camera).x - fx);
	const x0 = fx - halfHeir;
	const x1 = fx + halfHeir;
	if (cx + halfW <= x0 || cx - halfW >= x1 || cy + halfH <= y0 || cy - halfH >= y1) return;
	const raise = y1 - (cy - halfH) + GAP;
	const lower = cy + halfH - y0 + GAP;
	const shift = raise <= lower ? raise : -lower;
	caption.parent.worldToLocal(base.addScaledVector(up, shift / perUp));
	caption.position.copy(base);
}

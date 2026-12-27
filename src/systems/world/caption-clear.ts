import { type Camera, type Object3D, Vector3 } from 'three';

/** The heir's box on screen: this tall from the feet, this wide either side. Generous, so the hair and sword stay clear too. */
export const HEIR_HEIGHT = 2.3;
export const HEIR_HALF_WIDTH = 0.55;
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

/** Keep a moved caption or icon this far inside the frame, in normalised screen units. */
const EDGE = 0.95;
/** Stay on the side already taken unless the other is shorter by this much, so it doesn't flip as the heir walks under it. */
const HYSTERESIS = 0.12;
/** How quickly a caption glides home or across, per second: about a third of the way each 60 fps frame. */
const EASE_RATE = 20;

interface ClearState {
	/** Side taken last time: 1 above the heir, -1 below, 0 not moved. */
	side: number;
	/** Current shift along the camera's up axis, metres. */
	shift: number;
}

/**
 * Put a door tell's caption (or icon) at `home` (its parent's local space), moved up or down the
 * screen just far enough that it doesn't cover the heir (#210). It takes the shorter way, keeps
 * to the side it took until the other is clearly shorter, and stays inside the frame (#241
 * review). It is never short of clear of the heir, so moving off it or switching sides is
 * immediate; easing over `dt` seconds only softens the way home (#249 review). Captions are camera-facing sprites, so
 * they move along the camera's up axis and keep their size. `size` defaults to the object's scale.
 */
export function placeClearOfHeir(
	caption: Object3D,
	home: Vector3,
	heir: { x: number; z: number } | null,
	camera: Camera,
	dt: number,
	size: { w: number; h: number } = { w: caption.scale.x, h: caption.scale.y },
): void {
	const state = (caption.userData.clear ??= { side: 0, shift: 0 }) as ClearState;
	const settle = (target: number, perUp: number, upAxis: Vector3 | null, side = 0) => {
		const eased = state.shift + (target - state.shift) * (1 - Math.exp(-EASE_RATE * Math.max(0, dt)));
		// Never short of the clearance: only the way home eases.
		state.shift = side > 0 ? Math.max(eased, target) : side < 0 ? Math.min(eased, target) : eased;
		if (Math.abs(target - state.shift) < 1e-3) state.shift = target;
		caption.position.copy(home);
		if (state.shift === 0 || !upAxis || !caption.parent || perUp <= 0) return;
		caption.parent.localToWorld(base.copy(home)).addScaledVector(upAxis, state.shift);
		caption.parent.worldToLocal(base);
		caption.position.copy(base);
	};
	if (!heir || !caption.parent) {
		state.side = 0;
		state.shift = 0;
		caption.position.copy(home);
		return;
	}
	caption.parent.updateWorldMatrix(true, false);
	caption.parent.localToWorld(base.copy(home));
	right.setFromMatrixColumn(camera.matrixWorld, 0);
	up.setFromMatrixColumn(camera.matrixWorld, 1);
	const c = ndc(a.copy(base), camera);
	if (c.z > 1) return settle(0, 0, null);
	const cx = c.x;
	const cy = c.y;
	// Screen units per metre up and across, at the caption.
	const perUp = ndc(b.copy(base).add(up), camera).y - cy;
	const perRight = ndc(b.copy(base).add(right), camera).x - cx;
	if (perUp <= 0 || perRight <= 0) return settle(0, 0, null);
	const halfW = (size.w / 2) * perRight;
	const halfH = (size.h / 2) * perUp;
	// The heir as drawn: upright on screen (player/upright.ts) over its feet, plus a little floor in front.
	const fx = ndc(a.set(heir.x, 0, heir.z), camera).x;
	const y1 = ndc(a.set(heir.x, HEIR_HEIGHT, heir.z), camera).y;
	const y0 = ndc(a.set(heir.x, 0, heir.z + HEIR_FRONT), camera).y;
	const halfHeir = Math.abs(ndc(a.set(heir.x, 0, heir.z).addScaledVector(right, HEIR_HALF_WIDTH), camera).x - fx);
	if (cx + halfW <= fx - halfHeir || cx - halfW >= fx + halfHeir || cy + halfH <= y0 || cy - halfH >= y1) {
		state.side = 0;
		return settle(0, perUp, up);
	}
	const raise = y1 - (cy - halfH) + GAP;
	const lower = cy + halfH - y0 + GAP;
	// How far past the frame's top or bottom each choice would put it.
	const over = (side: number) => (side > 0 ? Math.max(0, cy + raise + halfH - EDGE) : Math.max(0, -EDGE - (cy - lower - halfH)));
	// A side that would leave the frame only goes there if neither fits; a fitting side always wins.
	const fits = (side: number) => over(side) === 0;
	const cost = (side: number) => (fits(side) ? (side > 0 ? raise : lower) : 100 + over(side));
	let side = cost(1) <= cost(-1) ? 1 : -1;
	if (state.side !== 0 && side !== state.side && fits(state.side) && cost(state.side) <= cost(side) + HYSTERESIS) side = state.side;
	state.side = side;
	// Clamped to the frame: if neither side fits, it stops at the edge rather than leaving the screen.
	// Never towards the heir, though: a home already past the edge stays put rather than stepping onto it.
	const shiftNdc = side > 0 ? Math.max(0, raise - over(1)) : Math.min(0, -(lower - over(-1)));
	settle(shiftNdc / perUp, perUp, up, side);
}

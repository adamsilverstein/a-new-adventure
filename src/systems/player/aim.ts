import type { InputDevice } from '@core/input/input';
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

/** How long after the mouse last moved key attacks still aim at it. A click always aims at it. */
export const MOUSE_AIM_SECONDS = 2;

/**
 * Whether an attack aims at the mouse (#211). A click always does. A key
 * does only if the mouse moved in play in the last MOUSE_AIM_SECONDS and no
 * move key was pressed since, so a keyboard player with the mouse parked, or
 * last used on a menu, swings the way they walk.
 */
export class MouseAim {
	private last = { x: NaN, y: NaN };
	private movedAt = -Infinity;

	/** Forget the pointer, so a move made in a menu or on a card doesn't count as aiming. */
	rebase(): void {
		this.last.x = this.last.y = NaN;
		this.movedAt = -Infinity;
	}

	/** Call once per step with the pointer, game time and whether a move key was freshly pressed. */
	observe(pointer: { x: number; y: number }, now: number, movePressed: boolean): void {
		// The first reading after a rebase is a baseline, not a move.
		const moved = !Number.isNaN(this.last.x) && (pointer.x !== this.last.x || pointer.y !== this.last.y);
		this.last.x = pointer.x;
		this.last.y = pointer.y;
		// The key wins a step they share (#606).
		if (movePressed) this.movedAt = -Infinity;
		else if (moved) this.movedAt = now;
	}

	/** True when this step's attack or cast should aim at the pointer. Never on a gamepad or touch: those aim along the stick or the facing. */
	active(now: number, device: InputDevice, clicked: boolean): boolean {
		if (device !== 'keyboard') return false;
		return clicked || now - this.movedAt <= MOUSE_AIM_SECONDS;
	}
}

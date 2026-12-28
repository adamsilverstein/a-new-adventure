import { type Quaternion, Vector3 } from 'three';

/** Points on a standing heir to keep in sight: how far to the side as the camera sees them, and how high, metres. */
const MIDDLE = [[0, 0.6], [0, 1.7]] as const;
/** Shins and both sides, which scenery can cover while it leaves the middle free (#631). */
const RIM = [[0, 0.25], [-0.28, 1], [0.28, 1]] as const;
/** Just past the sides: scenery that has faded stays so until it is clear of these, or it would blink as the heir walks along its edge. */
const PAST = [[-0.5, 1], [0.5, 1]] as const;

const spots = (of: readonly (readonly [number, number])[]) => of.map(() => new Vector3());

/** What of the heir the camera looks for, set anew each frame. */
export class Sight {
	readonly middle = spots(MIDDLE);
	readonly rim = spots(RIM);
	readonly past = spots(PAST);
	private readonly right = new Vector3();

	/** `at`: the heir's feet. `view`: which way the camera is turned. */
	aim(at: { x: number; z: number }, view: Quaternion): this {
		const { x, z } = this.right.set(1, 0, 0).applyQuaternion(view);
		for (const [points, of] of [[this.middle, MIDDLE], [this.rim, RIM], [this.past, PAST]] as const) {
			for (const [i, [side, up]] of of.entries()) points[i]!.set(at.x + x * side, up, at.z + z * side);
		}
		return this;
	}
}

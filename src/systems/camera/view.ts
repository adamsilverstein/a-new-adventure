import type { View } from '@core/entities';
import type { Vec2 } from '@core/types';
import { blendPose, type CameraPose } from './cinematic';
import { frameDuel } from './duel';
import { RIG } from './framing';

/** Seconds to go over to a view, and to come back from it. */
const OVER = 1.1;
const BACK = 1.6;
/** Smoothing within it; higher is tighter. The distance and the tilt go slower than the focus, so the picture swings rather than jerks. */
const FOCUS_RATE = 5;
const REACH_RATE = 2.4;

/** How far past the room's walls the picture may go, metres, where it looks. */
const OUTSIDE = 1.2;

/** Where the camera should be for a `view`, with the heir and what is beside them both in the picture, and no more of what lies outside the room than it must. */
export function viewPose(view: View, heir: Vec2, aspect: number, roomWidth = Infinity): CameraPose {
	const { pitchDeg, distance, beside } = view;
	const at = frameDuel({ x: heir.x + view.lead, z: view.z }, heir, beside ?? { ...heir, height: 2, half: 1 }, { pitchDeg, distance, fovDeg: RIG.fovDeg }, aspect);
	const across = Math.tan((RIG.fovDeg * Math.PI) / 360) * at.distance * aspect;
	const limit = Math.max(0, roomWidth / 2 + OUTSIDE - across);
	return { focus: { x: Math.max(-limit, Math.min(limit, at.x)), y: 0, z: at.z }, pitchDeg, distance: at.distance };
}

/** Eases the follow camera over to whatever `entities.view` asks for, and back to the usual pose. */
export class Viewing {
	private pose: CameraPose | null = null;
	private k = 0;

	/** The follow pose this frame, given the usual one. */
	blend(usual: CameraPose, view: View | null, heir: Vec2, aspect: number, dt: number, roomWidth?: number): CameraPose {
		if (view) {
			const want = viewPose(view, heir, aspect, roomWidth);
			if (!this.pose) this.pose = want;
			else {
				const near = 1 - Math.exp(-FOCUS_RATE * dt);
				const slow = 1 - Math.exp(-REACH_RATE * dt);
				const { focus } = blendPose(this.pose, want, near);
				const { pitchDeg, distance } = blendPose(this.pose, want, slow);
				this.pose = { focus, pitchDeg, distance };
			}
		}
		this.k = Math.min(1, Math.max(0, this.k + (view ? dt / OVER : -dt / BACK)));
		if (this.k === 0) this.pose = null;
		return this.pose ? blendPose(usual, this.pose, this.k * this.k * (3 - 2 * this.k)) : usual;
	}

	/** The picture isn't the usual one. */
	get on(): boolean {
		return this.k > 0;
	}

	/** Back to the usual pose at once. */
	clear(): void {
		this.pose = null;
		this.k = 0;
	}
}

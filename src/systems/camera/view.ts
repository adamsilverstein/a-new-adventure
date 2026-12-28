import type { View } from '@core/entities';
import type { Vec2 } from '@core/types';
import { blendPose, type CameraPose } from './cinematic';
import { type Clear, DUEL_RANGE, frameDuel, WIDEST } from './duel';
import { RIG } from './framing';

/** Seconds to go over to a view, and to come back from it. */
const OVER = 1.1;
const BACK = 1.6;
/** Smoothing within it; higher is tighter. The distance and the tilt go slower than the focus, so the picture swings rather than jerks. */
const FOCUS_RATE = 5;
const REACH_RATE = 2.4;

/** How far past the room's walls the picture may go, metres, where it looks. */
const OUTSIDE = 1.2;
/** Where the middle of what is beside the heir stays, as a share of half the picture's width. */
const SEEN = 0.8;

/** Where the camera should be for a `view`, with the heir and what is beside them both in the picture, and no more of what lies outside the room than it must. */
export function viewPose(view: View, heir: Vec2, aspect: number, roomWidth = Infinity, clear?: Clear): CameraPose {
	const { pitchDeg, distance, beside } = view;
	// `frameDuel` lets go of a guardian that is far off. This is wanted from any distance, so it is given it no further away than that.
	const reach = beside && Math.sqrt(Math.max(0, DUEL_RANGE ** 2 - (beside.z - heir.z) ** 2));
	const near = beside && { ...beside, x: heir.x + Math.max(-reach!, Math.min(reach!, beside.x - heir.x)) };
	const at = frameDuel({ x: heir.x + view.lead, z: view.z }, heir, near ?? { ...heir, height: 2, half: 1 }, { pitchDeg, distance, fovDeg: RIG.fovDeg }, aspect, clear);
	const wide = Math.tan((RIG.fovDeg * Math.PI) / 360) * aspect;
	const ahead = beside && view.ahead;
	// Pulled out until both fit with the heir no further out than that, if it can be.
	const gap = ahead ? Math.abs(beside.x - heir.x) / (wide * (ahead + SEEN)) : 0;
	const far = Math.min(distance * WIDEST, Math.max(at.distance, gap));
	const across = wide * far;
	const limit = Math.max(0, roomWidth / 2 + OUTSIDE - across);
	let x = Math.max(-limit, Math.min(limit, at.x));
	// The heir comes last, so they win.
	if (ahead) x = beside.x > heir.x ? Math.min(x, heir.x + across * ahead) : Math.max(x, heir.x - across * ahead);
	return { focus: { x, y: 0, z: at.z }, pitchDeg, distance: far };
}

/** Eases the follow camera over to whatever `entities.view` asks for, and back to the usual pose. */
export class Viewing {
	private pose: CameraPose | null = null;
	private k = 0;

	/** The follow pose this frame, given the usual one. `outlook`: this is how the room is always seen, so nothing swings over to it, and the heir stays in this part of the screen. */
	blend(usual: CameraPose, view: View | null, heir: Vec2, aspect: number, dt: number, roomWidth?: number, outlook?: Clear): CameraPose {
		if (view) {
			const want = viewPose(view, heir, aspect, roomWidth, outlook);
			if (!this.pose) this.pose = want;
			else {
				const near = 1 - Math.exp(-FOCUS_RATE * dt);
				const slow = 1 - Math.exp(-REACH_RATE * dt);
				const { focus } = blendPose(this.pose, want, near);
				const { pitchDeg, distance } = blendPose(this.pose, want, slow);
				this.pose = { focus, pitchDeg, distance };
			}
		}
		this.k = view && outlook ? 1 : Math.min(1, Math.max(0, this.k + (view ? dt / OVER : -dt / BACK)));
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

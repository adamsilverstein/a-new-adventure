import type { Vec3 } from '@core/types';
import { RIG } from './framing';

/** Where the camera looks from: a look-at point, pitch down from horizontal, and distance back along it (towards +z). */
export interface CameraPose {
	focus: Vec3;
	pitchDeg: number;
	distance: number;
}

/** Pitch for a cinematic close-up: low enough to see faces, not the tops of heads. */
export const CINEMATIC_PITCH_DEG = 20;

export interface CinematicRequest {
	id: string;
	focus: Vec3;
	distance: number;
	pushMs: number;
	holdMs: number;
	skipAfterMs?: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Blend two poses; `t` 0 is `a`, 1 is exactly `b`. */
export function blendPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
	// Exact at the ends, so the last frame of a return is the game framing to the bit.
	if (t >= 1) return { focus: { ...b.focus }, pitchDeg: b.pitchDeg, distance: b.distance };
	return {
		focus: { x: mix(a.focus.x, b.focus.x, t), y: mix(a.focus.y, b.focus.y, t), z: mix(a.focus.z, b.focus.z, t) },
		pitchDeg: mix(a.pitchDeg, b.pitchDeg, t),
		distance: mix(a.distance, b.distance, t),
	};
}

/** Camera position for a pose. */
export function posePosition(p: CameraPose): Vec3 {
	const pitch = (p.pitchDeg * Math.PI) / 180;
	return { x: p.focus.x, y: p.focus.y + p.distance * Math.sin(pitch), z: p.focus.z + p.distance * Math.cos(pitch) };
}

/** The game's own framing around a ground focus. */
export function gamePose(focus: Vec3): CameraPose {
	return { focus: { x: focus.x, y: 0, z: focus.z }, pitchDeg: RIG.pitchDeg, distance: RIG.distance };
}

/**
 * One push-in: from the game framing to the close-up over `pushMs`, hold, then
 * back over `pushMs`. The return blends towards the live game pose, so the
 * last frame lands exactly on it and following picks up without a jump.
 */
export class Cinematic {
	private elapsedMs = 0;
	private readonly close: CameraPose;
	private readonly start: CameraPose;

	constructor(
		readonly request: CinematicRequest,
		from: CameraPose,
	) {
		this.start = from;
		this.close = { focus: { ...request.focus }, pitchDeg: CINEMATIC_PITCH_DEG, distance: request.distance };
	}

	get totalMs(): number {
		return this.request.pushMs * 2 + this.request.holdMs;
	}

	get done(): boolean {
		return this.elapsedMs >= this.totalMs;
	}

	/** Skippable now: the request allows it and its time has come, and the return hasn't started. */
	get skippable(): boolean {
		const { skipAfterMs, pushMs, holdMs } = this.request;
		return skipAfterMs !== undefined && this.elapsedMs >= skipAfterMs && this.elapsedMs < pushMs + holdMs;
	}

	/** Jump to the start of the return; the camera still eases back and `ended` fires as usual. */
	skip(): void {
		if (this.skippable) this.elapsedMs = this.request.pushMs + this.request.holdMs;
	}

	advance(ms: number): void {
		this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + ms);
	}

	/** The pose now, given where the game camera would be this frame. */
	pose(game: CameraPose): CameraPose {
		const { pushMs, holdMs } = this.request;
		const t = this.elapsedMs;
		if (t < pushMs) return blendPose(this.start, this.close, smooth(t / pushMs));
		if (t < pushMs + holdMs) return this.close;
		if (pushMs === 0) return game;
		return blendPose(this.close, game, smooth(Math.min(1, (t - pushMs - holdMs) / pushMs)));
	}
}

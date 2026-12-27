import type { Vec3 } from '@core/types';
import { RIG } from './framing';

/** Where the camera looks from: a look-at point, pitch down from horizontal, and distance back along it (towards +z). */
export interface CameraPose {
	focus: Vec3;
	pitchDeg: number;
	distance: number;
	/** Turned round the focus from due south, degrees; positive looks from the east. Absent is 0. */
	yawDeg?: number;
}

/** Pitch for a cinematic close-up: low enough to see faces, not the tops of heads. */
export const CINEMATIC_PITCH_DEG = 20;

/** A pose on a request's `path`, and when the camera is there. Two keys at one time are a cut. */
export type CinematicKey = CameraPose & { atMs: number };

export interface CinematicRequest {
	id: string;
	focus: Vec3;
	distance: number;
	/** Instead of `CINEMATIC_PITCH_DEG`. */
	pitchDeg?: number;
	pushMs: number;
	holdMs: number;
	skipAfterMs?: number;
	/** Points besides the heir that scenery must not hide. */
	sight?: readonly Vec3[];
	path?: readonly CinematicKey[];
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Blend two poses; `t` 0 is `a`, 1 is exactly `b`. */
export function blendPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
	// Exact at the ends, so the last frame of a return is the game framing to the bit.
	if (t >= 1) return { focus: { ...b.focus }, pitchDeg: b.pitchDeg, distance: b.distance, ...(b.yawDeg === undefined ? {} : { yawDeg: b.yawDeg }) };
	return {
		focus: { x: mix(a.focus.x, b.focus.x, t), y: mix(a.focus.y, b.focus.y, t), z: mix(a.focus.z, b.focus.z, t) },
		pitchDeg: mix(a.pitchDeg, b.pitchDeg, t),
		distance: mix(a.distance, b.distance, t),
		...(a.yawDeg || b.yawDeg ? { yawDeg: mix(a.yawDeg ?? 0, b.yawDeg ?? 0, t) } : {}),
	};
}

/** Where the camera is on a path at `ms`: eased between keys, held before the first and after the last. */
export function pathPose(path: readonly CinematicKey[], ms: number): CameraPose {
	const next = path.findIndex((k) => k.atMs > ms);
	if (next === 0) return path[0]!;
	if (next < 0) return path[path.length - 1]!;
	const a = path[next - 1]!;
	const b = path[next]!;
	return blendPose(a, b, smooth((ms - a.atMs) / (b.atMs - a.atMs)));
}

/** Camera position for a pose. */
export function posePosition(p: CameraPose): Vec3 {
	const pitch = (p.pitchDeg * Math.PI) / 180;
	const yaw = ((p.yawDeg ?? 0) * Math.PI) / 180;
	const out = p.distance * Math.cos(pitch);
	return { x: p.focus.x + out * Math.sin(yaw), y: p.focus.y + p.distance * Math.sin(pitch), z: p.focus.z + out * Math.cos(yaw) };
}

/** The game's own framing around a ground focus, `distance` metres off (wider while a guardian has to fit in it). */
export function gamePose(focus: Vec3, distance = RIG.distance): CameraPose {
	return { focus: { x: focus.x, y: 0, z: focus.z }, pitchDeg: RIG.pitchDeg, distance };
}

/**
 * One push-in: from the game framing to the close-up over `pushMs`, hold, then
 * back over `pushMs`. The return blends towards the live game pose, so the
 * last frame lands exactly on it and following picks up without a jump.
 * With a `path` the shot opens on its first key, a cut, and moves along it for
 * the length of the push and the hold. With `pushMs` 0 it cuts back as well.
 */
export class Cinematic {
	private elapsedMs = 0;
	private readonly close: CameraPose;
	private readonly start: CameraPose;
	/** Where the return sets off from. */
	private leaves: CameraPose;

	constructor(
		readonly request: CinematicRequest,
		from: CameraPose,
	) {
		this.start = from;
		this.close = { focus: { ...request.focus }, pitchDeg: request.pitchDeg ?? CINEMATIC_PITCH_DEG, distance: request.distance };
		// A short shot is over before its path is.
		this.leaves = request.path ? pathPose(request.path, request.pushMs + request.holdMs) : this.close;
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
		if (!this.skippable) return;
		// From wherever the path has got to, or a skip would jump to its last key first.
		if (this.request.path) this.leaves = pathPose(this.request.path, this.elapsedMs);
		this.elapsedMs = this.request.pushMs + this.request.holdMs;
	}

	advance(ms: number): void {
		this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + ms);
	}

	/** The pose now, given where the game camera would be this frame. */
	pose(game: CameraPose): CameraPose {
		const { pushMs, holdMs, path } = this.request;
		const t = this.elapsedMs;
		if (path && t < pushMs + holdMs) return pathPose(path, t);
		if (t < pushMs) return blendPose(this.start, this.close, smooth(t / pushMs));
		if (t < pushMs + holdMs) return this.close;
		if (pushMs === 0) return game;
		return blendPose(this.leaves, game, smooth(Math.min(1, (t - pushMs - holdMs) / pushMs)));
	}
}

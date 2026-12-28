/**
 * The seal-break cinematic (#71) as pure timing. camera/ plays the push-in
 * and return from one `cinematic:request`; guardian/ stages the hold: the
 * seal cracks and light runs out of it. No words lie over it: the
 * line that says where to go comes after.
 */
export const SEAL_SHOT = {
	// ':kneel' asks player/ to kneel the heir for the shot, which also clears the stone.
	id: 'seal-break:kneel',
	/** Camera distance from the seal: far enough that the whole heir kneels in front of the light. */
	distance: 10.8,
	/** Height the camera looks at: low enough that the heir clears the band under it. */
	focusY: 1.75,
	/** The river seal's, from further back: the lanterns on the path, and the whole castle over its gate. */
	castle: { focus: { x: 0, y: 1.9, z: -0.6 }, distance: 15, pitchDeg: 18 },
	pushMs: 700,
	holdMs: 6500,
	/** Nothing skips it before this, so the break itself always lands. */
	skipAfterMs: 2000,
} as const;

/**
 * The heir backs off the stone's base as the shot begins: its steps are drawn wider than the stone
 * they collide with, so an heir at the face knelt in them. `clear` is metres from the stone's middle:
 * past the steps, and short of the low stones the forest seal's cleared state sets beside it.
 */
export const SEAL_STAND = { clear: 1.6, ms: 350 } as const;

/** Where an heir at `from` has backed to, `ms` into the shot: straight out from the stone, or nowhere if already clear. */
export function backOff(from: { x: number; z: number }, stone: { x: number; z: number }, ms: number): { x: number; z: number } {
	const [dx, dz] = [from.x - stone.x, from.z - stone.z];
	const d = Math.hypot(dx, dz);
	if (d >= SEAL_STAND.clear) return { x: from.x, z: from.z };
	const k = unit(ms / SEAL_STAND.ms);
	const out = (SEAL_STAND.clear - d) * k * (2 - k);
	// Dead centre has no way out of its own: the front.
	const [ux, uz] = d > 1e-3 ? [dx / d, dz / d] : [0, 1];
	return { x: from.x + ux * out, z: from.z + uz * out };
}

/** Beat starts, in ms from the request. */
export const BEATS = {
	crack: 700,
	light: 1500,
	/** The pieces drop, before the camera starts back. */
	fade: 6600,
	end: SEAL_SHOT.pushMs * 2 + SEAL_SHOT.holdMs,
} as const;

export type Beat = 'push' | 'crack' | 'light' | 'fade' | 'return' | 'done';

export function beatAt(ms: number): Beat {
	if (ms >= BEATS.end) return 'done';
	if (ms >= SEAL_SHOT.pushMs + SEAL_SHOT.holdMs) return 'return';
	if (ms >= BEATS.fade) return 'fade';
	if (ms >= BEATS.light) return 'light';
	if (ms >= BEATS.crack) return 'crack';
	return 'push';
}

/**
 * The way on after the break (#215): light runs from the seal to the gate
 * beyond it, and stays lit while the caption after the show is up.
 */
export const WAY = {
	/** The light sets off just after the burst. */
	startMs: 1800,
	runMs: 1200,
	/** How long the caption after the show stays up; the gate stays lit with it. */
	afterMs: 7000,
	fadeMs: 1200,
} as const;

const unit = (v: number) => Math.min(1, Math.max(0, v));

/**
 * How far the light has run towards the gate and how bright it is, both 0..1.
 * `showMs` while the cinematic plays, `afterMs` once it has ended or been
 * skipped: a skip still lights the whole way, so the heir is never left
 * without a next step.
 */
export function wayAt(showMs: number | null, afterMs: number | null): { run: number; glow: number } {
	if (showMs !== null) {
		const run = unit((showMs - WAY.startMs) / WAY.runMs);
		return { run, glow: run > 0 ? 1 : 0 };
	}
	if (afterMs !== null) return { run: 1, glow: unit(1 - (afterMs - WAY.afterMs) / WAY.fadeMs) };
	return { run: 0, glow: 0 };
}

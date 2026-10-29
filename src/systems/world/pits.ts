import { inRect, type Rect } from './geometry';

/** How far into a gap the heir's centre must be before they fall. Forgives clipped edges. */
export const FALL_MARGIN = 0.3;
/** Below this height the heir has fallen through, whatever the gap test says. */
export const FALL_Y = -2;

/**
 * Pits: a heir who walks (not dashes) into a gap falls and comes back at the
 * last place they stood safely. Pure, so the rule is unit-tested; world/
 * feeds it the heir each fixed step.
 */
export class PitTracker {
	private safe: { x: number; z: number } | null = null;
	private gaps: Rect[] = [];

	reset(gaps: Rect[], start: { x: number; z: number }): void {
		this.gaps = gaps;
		this.safe = { x: start.x, z: start.z };
	}

	/** Returns where to put the heir back if they just fell, else null. */
	step(pos: { x: number; y: number; z: number }, dashing: boolean): { x: number; z: number } | null {
		const nearGap = this.gaps.some((g) => inRect(pos, g, -0.6));
		if (!dashing && !nearGap && pos.y > FALL_Y) this.safe = { x: pos.x, z: pos.z };
		const fell = pos.y < FALL_Y || (!dashing && this.gaps.some((g) => inRect(pos, g, FALL_MARGIN)));
		return fell && this.safe ? { ...this.safe } : null;
	}
}

import { inRect, type Rect } from './geometry';

/** How far into a gap the heir's centre must be before they fall. Forgives clipped edges. */
export const FALL_MARGIN = 0.3;
/** Below this height the heir has fallen through, whatever the gap test says. */
export const FALL_Y = -2;
/** After a fall the lip holds the heir back until they let go or walk this far from every gap. */
export const REARM_DISTANCE = 2.5;
/** How far outside the gap a held heir is stopped. */
const LIP = 0.4;

export type PitResult = { kind: 'fall'; to: { x: number; z: number } } | { kind: 'hold'; to: { x: number; z: number } } | null;

/**
 * Pits: a heir who walks (not dashes) into a gap falls and comes back at the
 * last place they stood safely. After one fall the edge holds them (no
 * repeat falls) until they release the stick or step away, so holding a
 * direction into the gap can't fall over and over. Pure, so the rule is
 * unit-tested; world/ feeds it the heir each fixed step.
 */
export class PitTracker {
	private safe: { x: number; z: number } | null = null;
	private gaps: Rect[] = [];
	private held = false;

	reset(gaps: Rect[], start: { x: number; z: number }): void {
		this.gaps = gaps;
		this.safe = { x: start.x, z: start.z };
		this.held = false;
	}

	/** `moving`: whether the heir is pushing a direction this step. */
	step(pos: { x: number; y: number; z: number }, dashing: boolean, moving = true): PitResult {
		const nearGap = this.gaps.some((g) => inRect(pos, g, -0.6));
		if (!dashing && !nearGap && pos.y > FALL_Y) this.safe = { x: pos.x, z: pos.z };
		if (this.held && (!moving || dashing || !this.gaps.some((g) => inRect(pos, g, -REARM_DISTANCE)))) this.held = false;

		if (pos.y < FALL_Y && this.safe) return this.fall();
		if (dashing) return null;
		const gap = this.gaps.find((g) => inRect(pos, g, this.held ? -LIP : FALL_MARGIN));
		if (!gap) return null;
		if (this.held) return { kind: 'hold', to: pushOut(pos, gap) };
		return this.safe ? this.fall() : null;
	}

	private fall(): PitResult {
		this.held = true;
		// The floor can go after the heir stood on it (a plank that broke under them): land on the lip instead.
		const gone = this.gaps.find((g) => inRect(this.safe!, g, -LIP));
		if (gone) this.safe = pushOut(this.safe!, gone);
		return { kind: 'fall', to: { ...this.safe! } };
	}
}

/** Nearest point just outside `gap` (by LIP) from `pos`, across the closest edge. */
function pushOut(pos: { x: number; z: number }, gap: Rect): { x: number; z: number } {
	const dx = gap.w / 2 + LIP - Math.abs(pos.x - gap.x);
	const dz = gap.d / 2 + LIP - Math.abs(pos.z - gap.z);
	if (dx < dz) return { x: gap.x + Math.sign(pos.x - gap.x || -1) * (gap.w / 2 + LIP), z: pos.z };
	return { x: pos.x, z: gap.z + Math.sign(pos.z - gap.z || -1) * (gap.d / 2 + LIP) };
}

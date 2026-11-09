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
	/** Where the heir came into the room: the last resort when no lip is clear of every gap. */
	private start = { x: 0, z: 0 };

	reset(gaps: Rect[], start: { x: number; z: number }): void {
		this.gaps = gaps;
		this.start = { x: start.x, z: start.z };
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
		if (this.held) return { kind: 'hold', to: this.landing(pos, gap) };
		return this.safe ? this.fall() : null;
	}

	private fall(): PitResult {
		this.held = true;
		// The floor can go after the heir stood on it (a plank that broke under them): land on the lip instead.
		const gone = this.gaps.find((g) => inRect(this.safe!, g, -LIP));
		if (gone) this.safe = this.landing(this.safe!, gone);
		return { kind: 'fall', to: { ...this.safe! } };
	}

	/**
	 * A spot on `gap`'s lip clear of every gap: the nearest edge first, stepping
	 * on through any gap that touches it (a broken plank beside a missing one),
	 * then the other edges, then where the heir came in.
	 */
	private landing(pos: { x: number; z: number }, gap: Rect): { x: number; z: number } {
		const inside = (p: { x: number; z: number }) => this.gaps.find((g) => inRect(p, g, -LIP + 1e-6));
		const edges = [
			{ x: pos.x, z: gap.z - gap.d / 2 - LIP },
			{ x: pos.x, z: gap.z + gap.d / 2 + LIP },
			{ x: gap.x - gap.w / 2 - LIP, z: pos.z },
			{ x: gap.x + gap.w / 2 + LIP, z: pos.z },
		].sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z));
		for (const edge of edges) {
			let p = edge;
			// Carry on the same way through touching gaps, a few at most.
			for (let i = 0; i <= this.gaps.length; i++) {
				const g = inside(p);
				if (!g) return p;
				const dx = Math.sign(p.x - pos.x);
				const dz = Math.sign(p.z - pos.z);
				p = dx ? { x: g.x + dx * (g.w / 2 + LIP), z: p.z } : { x: p.x, z: g.z + dz * (g.d / 2 + LIP) };
			}
		}
		return { ...this.start };
	}
}

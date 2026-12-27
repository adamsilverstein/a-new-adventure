import { inRect, WALL_THICKNESS, type Rect } from './geometry';

/** How far into a gap the heir's centre must be before they fall. Forgives clipped edges. */
export const FALL_MARGIN = 0.3;
/** Below this height the heir has fallen through, whatever the gap test says. */
export const FALL_Y = -2;
/** After a fall the lip holds the heir back until they let go or walk this far from every gap. */
export const REARM_DISTANCE = 2.5;
/** How far outside the gap a held heir is stopped. */
const LIP = 0.4;
/** The heir's body radius (player/), and how far a collider lets it lean into a wall. */
const BODY = 0.4;
const LEAN = 0.05;
/**
 * How far from the room an heir still counts as having slipped through its wall, metres. Checked every
 * step, so a real one is caught at the wall. Further out is somewhere a test put them for open space.
 */
const OUTSIDE = 3;

/** Where the heir can stand, gaps aside: the room's floor, less its solid blocks. */
export interface Ground {
	room: Rect;
	solids: readonly Rect[];
}
const OPEN_GROUND: Ground = { room: { x: 0, z: 0, w: Infinity, d: Infinity }, solids: [] };

export type PitResult = { kind: 'fall'; to: { x: number; z: number } } | { kind: 'hold'; to: { x: number; z: number } } | { kind: 'back'; to: { x: number; z: number } } | null;

/**
 * Pits: a heir who walks (not dashes) into a gap falls and comes back at the
 * last place they stood safely. After one fall the edge holds them (no
 * repeat falls) until they release the stick or step away, so holding a
 * direction into the gap can't fall over and over. An heir who ends up past the
 * room's walls is put back where they last stood inside (#587). Pure, so the rule is
 * unit-tested; world/ feeds it the heir each fixed step.
 */
export class PitTracker {
	private safe: { x: number; z: number } | null = null;
	private gaps: Rect[] = [];
	private held = false;
	/** Where the heir came into the room: the last resort when no lip is clear of every gap. */
	private start = { x: 0, z: 0 };
	/** The last spot clear of every lip the heir stood on: which side of a gap they are on. */
	private footing = { x: 0, z: 0 };
	private ground = OPEN_GROUND;

	reset(gaps: Rect[], start: { x: number; z: number }, ground: Ground = OPEN_GROUND): void {
		this.ground = ground;
		this.gaps = gaps;
		this.start = { x: start.x, z: start.z };
		this.safe = { x: start.x, z: start.z };
		this.footing = { x: start.x, z: start.z };
		this.held = false;
	}

	/** The heir got here some way this never saw, on foot over a dry river bed: this is their side of every gap now. */
	settle(pos: { x: number; z: number }): void {
		this.safe = { x: pos.x, z: pos.z };
		this.footing = { x: pos.x, z: pos.z };
		this.held = false;
	}

	/** `moving`: whether the heir is pushing a direction this step. */
	step(pos: { x: number; y: number; z: number }, dashing: boolean, moving = true): PitResult {
		const { room } = this.ground;
		if (this.safe && !inRect(pos, room, -WALL_THICKNESS) && inRect(pos, room, -OUTSIDE)) return { kind: 'back', to: { ...this.safe } };
		const nearGap = this.gaps.some((g) => inRect(pos, g, -0.6));
		if (!dashing && !nearGap && pos.y > FALL_Y && inRect(pos, room)) this.safe = { x: pos.x, z: pos.z };
		if (!dashing && !this.gaps.some((g) => inRect(pos, g, -LIP + 1e-6)) && inRect(pos, room)) this.footing = { x: pos.x, z: pos.z };
		if (this.held && (!moving || dashing || !this.gaps.some((g) => inRect(pos, g, -REARM_DISTANCE)))) this.held = false;

		if (pos.y < FALL_Y && this.safe) return this.fall();
		if (dashing) return null;
		const gap = this.gaps.find((g) => inRect(pos, g, this.held ? -LIP : FALL_MARGIN));
		if (!gap) return null;
		if (this.held) return { kind: 'hold', to: this.landing(pos, this.footing) ?? { ...this.footing } };
		return this.safe ? this.fall() : null;
	}

	private fall(): PitResult {
		this.held = true;
		// The floor can go after the heir stood on it (a plank that broke under them): land on the lip instead.
		if (this.gaps.some((g) => inRect(this.safe!, g, -LIP))) this.safe = this.landing(this.safe!, this.safe!) ?? { ...this.start };
		this.footing = { ...this.safe! };
		return { kind: 'fall', to: { ...this.safe! } };
	}

	/**
	 * The nearest spot to `pos` on a lip where the heir can stand: clear of every
	 * gap, inside the room and off its walls (#587). Where gaps touch, that can be the
	 * corner their lips make. Always on the side of `side`, so a fall never carries the
	 * heir over a gap. Null when there is no such spot.
	 */
	private landing(pos: { x: number; z: number }, side: { x: number; z: number }): { x: number; z: number } | null {
		const { room, solids } = this.ground;
		// A body pressed to a wall leans in a little: judge it from where it belongs.
		const from = { x: clamp(pos.x, room.x, room.w / 2 - BODY), z: clamp(pos.z, room.z, room.d / 2 - BODY) };
		const overGap = (p: { x: number; z: number }) => this.gaps.some((g) => inRect(p, g, -LIP + 1e-6));
		const stands = (p: { x: number; z: number }) => inRect(p, room, BODY - LEAN) && !solids.some((b) => inRect(p, b, -BODY + LEAN)) && !overGap(p);
		// A gap that opened under `side` (a broken plank) is no barrier: they were standing on it.
		const wide = 2 * (BODY - LEAN);
		const barriers = [...this.gaps.filter((g) => !inRect(side, g)), ...solids.map((b) => ({ x: b.x, z: b.z, w: b.w + wide, d: b.d + wide }))];
		const xs = [from.x, ...this.gaps.flatMap((g) => [g.x - g.w / 2 - LIP, g.x + g.w / 2 + LIP])];
		const zs = [from.z, ...this.gaps.flatMap((g) => [g.z - g.d / 2 - LIP, g.z + g.d / 2 + LIP])];
		let best: { x: number; z: number } | null = null;
		let bestD = Infinity;
		for (const x of xs)
			for (const z of zs) {
				const d = Math.hypot(x - pos.x, z - pos.z);
				if (d >= bestD || !stands({ x, z }) || barriers.some((b) => crosses(side, { x, z }, b))) continue;
				best = { x, z };
				bestD = d;
			}
		return best;
	}
}

const clamp = (v: number, centre: number, half: number): number => Math.min(centre + half, Math.max(centre - half, v));

/** Whether the straight line from `a` to `b` passes through `r`. */
function crosses(a: { x: number; z: number }, b: { x: number; z: number }, r: Rect): boolean {
	let from = 0;
	let to = 1;
	for (const [p, q, centre, half] of [
		[a.x, b.x, r.x, r.w / 2],
		[a.z, b.z, r.z, r.d / 2],
	] as const) {
		const d = q - p;
		if (Math.abs(d) < 1e-9) {
			if (Math.abs(p - centre) >= half) return false;
			continue;
		}
		const t0 = (centre - half - p) / d;
		const t1 = (centre + half - p) / d;
		from = Math.max(from, Math.min(t0, t1));
		to = Math.min(to, Math.max(t0, t1));
	}
	return from < to;
}

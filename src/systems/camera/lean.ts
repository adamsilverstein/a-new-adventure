import type { Vec2 } from '@core/types';

/** Metres the picture may move aside, and the steps in which it looks for the least that does. */
const MOST = 6;
const STEP = 0.5;
const WAYS = 16;
/** Seconds between looks, and how fast the picture goes over: gently, since nobody has landed yet. */
const EVERY = 0.2;
const RATE = 4;
/** Metres a second at most, and how fast it gets up to that and comes to a stop. */
const FASTEST = 4;
const STARTS = 14;
const STOPS = 40;

const NONE: Vec2 = { x: 0, z: 0 };

/** How well a point is seen with the picture moved by `lean`: 0 hidden, 1 only behind a line at the foot of the screen, 2 clear. */
export type Seen = (p: Vec2, lean: Vec2) => 0 | 1 | 2;

/**
 * The least the picture has to move for all of `points` to be in the clear, and where that can't be, for as many as can,
 * the first of them, the heir, before all others. Only between equals does it count who is behind a line.
 * `now` is kept while it does and is still needed.
 */
export function leanFor(points: readonly Vec2[], seen: Seen, now: Vec2 = NONE): Vec2 {
	const n = points.length;
	const worth = (lean: Vec2) =>
		points.reduce((sum, p, i) => {
			const s = seen(p, lean);
			return sum + (s ? (i ? 1 : n) * (n + 1) : 0) + (s === 2 ? 1 : 0);
		}, 0);
	const all = (2 * n - 1) * (n + 1) + n;
	let best = NONE;
	let most = worth(NONE);
	if (most === all) return NONE;
	const kept = worth(now);
	if (kept === all) return now;
	for (let r = STEP; r <= MOST; r += STEP) {
		for (let i = 0; i < WAYS; i++) {
			const a = (i / WAYS) * Math.PI * 2;
			const lean = { x: Math.cos(a) * r, z: Math.sin(a) * r };
			const w = worth(lean);
			if (w <= most) continue;
			most = w;
			best = lean;
			if (w === all) return best;
		}
	}
	return kept >= most ? now : best;
}

/** Moves the picture aside for whoever is about to land (`entities.watch`), and back after it. */
export class Lean {
	readonly now: Vec2 = { x: 0, z: 0 };
	private want: Vec2 = NONE;
	private wait = 0;
	private speed: Vec2 = { x: 0, z: 0 };

	/**
	 * `seen` as in `leanFor`; it is only asked for when the picture is looked at again. `hold`: a blow is on its way,
	 * and the ground must not slide under an heir who is judging where to step.
	 */
	follow(points: readonly Vec2[] | null, seen: () => Seen, dt: number, hold = false): Vec2 {
		this.wait -= dt;
		if (!points) this.want = NONE;
		else if (this.wait <= 0) {
			this.wait = EVERY;
			this.want = leanFor(points, seen(), this.want);
		}
		const { now, speed, want } = this;
		const [x, z] = hold ? [0, 0] : [(want.x - now.x) * RATE, (want.z - now.z) * RATE];
		const over = Math.max(1, Math.hypot(x, z) / FASTEST);
		// It sets off and stops within a few frames rather than in one.
		const k = 1 - Math.exp(-(hold ? STOPS : STARTS) * dt);
		speed.x += (x / over - speed.x) * k;
		speed.z += (z / over - speed.z) * k;
		now.x += speed.x * dt;
		now.z += speed.z * dt;
		return now;
	}

	/** Whether the picture is aside, or may have to go there for these. */
	moving(points: readonly Vec2[] | null): boolean {
		return points !== null || Math.hypot(this.now.x, this.now.z) > 0.01;
	}

	clear(): void {
		this.want = NONE;
		this.wait = this.now.x = this.now.z = this.speed.x = this.speed.z = 0;
	}
}

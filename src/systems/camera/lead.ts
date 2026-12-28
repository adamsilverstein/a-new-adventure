import type { Vec2 } from '@core/types';
import { lookAhead } from './framing';

/** How fast the picture follows, per second; higher is tighter. */
export const FOLLOW_RATE = 7;
/** How fast the extra lead of a stride comes, per second. */
const COMES = 3.5;
/** How it goes: a critically damped spring, so it sets off slowly. It is on the way out just as something wakes, and must not shake the picture then. */
const GOES = 2;
/** Slower than this counts as standing, metres a second. */
const STILL = 0.5;

/** The heir and the picture this frame. */
export interface LeadFrame {
	position: Vec2;
	velocity: Vec2;
	dashing: boolean;
	/** 0 at the ordinary run, 1 at full stride. */
	stride: number;
	/** Where the picture is now. */
	focus: Vec2;
	/** Something wants the heir. */
	alarmed: boolean;
}

/**
 * How far ahead of the heir the picture looks: a little at a run, and further at full stride (#640).
 * That extra lead outlasts the stride. A dash or a wall ends a stride at once, and the picture would jump
 * back. Instead it waits for the heir to come up to it, and one who stands still keeps it.
 */
export class Lead {
	/** What the stride adds, metres. */
	private extra: Vec2 = { x: 0, z: 0 };
	/** How fast that is going, metres a second. */
	private rate: Vec2 = { x: 0, z: 0 };
	private coming = false;
	/** The whole of it last frame. */
	private all: Vec2 = { x: 0, z: 0 };

	step(dt: number, { position, velocity, dashing, stride, focus, alarmed }: LeadFrame): Vec2 {
		const usual = dashing ? { x: 0, z: 0 } : lookAhead(velocity);
		const full = dashing ? usual : lookAhead(velocity, stride);
		const want = { x: full.x - usual.x, z: full.z - usual.z };
		let { extra } = this;
		let had = Math.hypot(extra.x, extra.z);
		const speed = Math.hypot(velocity.x, velocity.z);
		const more = Math.hypot(want.x, want.z) >= had && want.x * extra.x + want.z * extra.z >= 0;
		if (this.coming && !more && had > 0) {
			// The picture is still on its way to that lead. It goes back from where it is, not from where it was going.
			const way = { x: extra.x / had, z: extra.z / had };
			const shown = (focus.x - position.x - usual.x) * way.x + (focus.z - position.z - usual.z) * way.z + speed / FOLLOW_RATE;
			had = Math.min(had, Math.max(0, shown));
			extra = { x: way.x * had, z: way.z * had };
		}
		this.coming = more;
		if (more) {
			const k = 1 - Math.exp(-COMES * dt);
			this.extra = { x: extra.x + (want.x - extra.x) * k, z: extra.z + (want.z - extra.z) * k };
			this.rate = { x: 0, z: 0 };
		} else {
			const [x, vx] = spring(extra.x, this.rate.x, want.x, dt);
			const [z, vz] = spring(extra.z, this.rate.z, want.z, dt);
			this.extra = { x, z };
			this.rate = { x: vx, z: vz };
		}
		// On their way there, or standing: never less than keeps the picture where it is.
		const onward = speed < STILL || velocity.x * extra.x + velocity.z * extra.z >= speed * had * 0.7;
		if (!more && onward && !alarmed && had > 0) {
			const way = { x: extra.x / had, z: extra.z / had };
			const holds = Math.min(this.all.x * way.x + this.all.z * way.z, (focus.x - position.x) * way.x + (focus.z - position.z) * way.z);
			const short = holds - (usual.x + this.extra.x) * way.x - (usual.z + this.extra.z) * way.z;
			if (short > 0) {
				this.extra = { x: this.extra.x + way.x * short, z: this.extra.z + way.z * short };
				this.rate = { x: 0, z: 0 };
			}
		}
		this.all = { x: usual.x + this.extra.x, z: usual.z + this.extra.z };
		return this.all;
	}

	/** A new room or a cut: nothing to ease from. */
	reset(): void {
		this.extra = this.rate = this.all = { x: 0, z: 0 };
	}
}

/** `dt` of the way out: exact, so the frames' length makes no difference. */
function spring(from: number, rate: number, to: number, dt: number): [number, number] {
	const off = from - to;
	const pull = rate + GOES * off;
	const left = Math.exp(-GOES * dt);
	return [to + (off + pull * dt) * left, (rate - GOES * pull * dt) * left];
}

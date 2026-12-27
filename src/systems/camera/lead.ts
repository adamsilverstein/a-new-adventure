import type { Vec2 } from '@core/types';
import { lookAhead } from './framing';

/** How fast the extra lead of a stride goes once it is over, per second. Quicker when something wants the heir, so what woke behind them is soon in the picture. */
const EASE = 4;
const EASE_ALARMED = 10;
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
	/** The whole of it last frame. */
	private all: Vec2 = { x: 0, z: 0 };

	step(dt: number, { position, velocity, dashing, stride, focus, alarmed }: LeadFrame): Vec2 {
		const usual = dashing ? { x: 0, z: 0 } : lookAhead(velocity);
		const full = dashing ? usual : lookAhead(velocity, stride);
		const want = { x: full.x - usual.x, z: full.z - usual.z };
		const had = Math.hypot(this.extra.x, this.extra.z);
		if (Math.hypot(want.x, want.z) >= had) {
			this.extra = want;
		} else {
			const way = { x: this.extra.x / had, z: this.extra.z / had };
			const k = 1 - Math.exp(-(alarmed ? EASE_ALARMED : EASE) * dt);
			this.extra = { x: this.extra.x + (want.x - this.extra.x) * k, z: this.extra.z + (want.z - this.extra.z) * k };
			// On their way there, or standing: never less than keeps the picture where it is.
			const speed = Math.hypot(velocity.x, velocity.z);
			const onward = speed < STILL || velocity.x * way.x + velocity.z * way.z >= speed * 0.7;
			if (onward && !alarmed) {
				const holds = Math.min(this.all.x * way.x + this.all.z * way.z, (focus.x - position.x) * way.x + (focus.z - position.z) * way.z);
				const short = holds - (usual.x + this.extra.x) * way.x - (usual.z + this.extra.z) * way.z;
				if (short > 0) this.extra = { x: this.extra.x + way.x * short, z: this.extra.z + way.z * short };
			}
		}
		this.all = { x: usual.x + this.extra.x, z: usual.z + this.extra.z };
		return this.all;
	}

	/** A new room or a cut: nothing to ease from. */
	reset(): void {
		this.extra = this.all = { x: 0, z: 0 };
	}
}

import type { Vec3 } from '@core/types';

/** How fast a kick springs back once the hit pause lets go, per second. */
const KICK_DECAY = 16;

/**
 * Screen shake in two parts. A kick jolts the view along a blow, holds through the hit pause and
 * springs back: the shake for hits. Trauma is for blasts and slams with no direction; its offset
 * grows with trauma squared so small ones stay subtle, on smooth noise so it reads as a jolt rather
 * than jitter. Both run on real time and share one limit.
 */
export class Shake {
	trauma = 0;
	/** Seconds trauma is held before it starts to decay (from fx:shake durationMs). */
	private hold = 0;
	private t = 0;
	private kickX = 0;
	private kickZ = 0;
	readonly offset: Vec3 = { x: 0, y: 0, z: 0 };

	constructor(
		private readonly maxOffset: number,
		private readonly decayPerSecond = 2.2,
	) {}

	add(amount: number, holdSeconds = 0): void {
		this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
		this.hold = Math.max(this.hold, holdSeconds);
	}

	/** Jolt the picture `metres` along `direction` (XZ). A second kick in one tick replaces a smaller one; they don't add up. */
	kick(direction: Vec3, metres: number): void {
		const l = Math.hypot(direction.x, direction.z);
		if (l < 1e-6 || metres <= Math.hypot(this.kickX, this.kickZ)) return;
		// The camera moves against the blow, so what it sees moves with it.
		this.kickX = (-direction.x / l) * metres;
		this.kickZ = (-direction.z / l) * metres;
	}

	/** Advance by `dt` real seconds and write the offset, scaled by `multiplier` (0 = off). `frozen` in a hit pause. */
	update(dt: number, multiplier: number, frozen = false): Vec3 {
		this.t += dt;
		if (this.hold > 0) this.hold = Math.max(0, this.hold - dt);
		else this.trauma = Math.max(0, this.trauma - this.decayPerSecond * dt);
		const m = Math.max(0, multiplier);
		const amp = this.maxOffset * this.trauma * this.trauma * m;
		const f = 38;
		const o = this.offset;
		o.x = this.kickX * m;
		o.y = 0;
		o.z = this.kickZ * m;
		if (amp > 0) {
			o.x += amp * noise(this.t * f, 0.0);
			o.y += amp * 0.6 * noise(this.t * f, 17.3);
			o.z += amp * noise(this.t * f, 41.9);
		}
		// One limit for the two together, however many blows land.
		const over = Math.hypot(o.x, o.z) / (this.maxOffset * Math.max(m, 1e-6));
		if (over > 1) {
			o.x /= over;
			o.z /= over;
		}
		if (!frozen) {
			const k = Math.exp(-KICK_DECAY * dt);
			this.kickX = Math.abs(this.kickX) < 1e-3 ? 0 : this.kickX * k;
			this.kickZ = Math.abs(this.kickZ) < 1e-3 ? 0 : this.kickZ * k;
		}
		return o;
	}

	reset(): void {
		this.trauma = this.hold = this.kickX = this.kickZ = 0;
		this.offset.x = this.offset.y = this.offset.z = 0;
	}
}

/** Cheap smooth 1D noise in [-1, 1]: a sum of incommensurate sines. */
function noise(t: number, seed: number): number {
	return (Math.sin(t + seed) * 0.6 + Math.sin(t * 1.73 + seed * 2.1) * 0.3 + Math.sin(t * 2.91 + seed * 3.7) * 0.1);
}

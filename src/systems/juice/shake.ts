import type { Vec3 } from '@core/types';

/**
 * Trauma-based screen shake: hits add trauma, offset grows with trauma
 * squared so small hits stay subtle and big ones kick. Smooth noise, not
 * white, so it reads as a jolt rather than jitter. Runs on real time.
 */
export class Shake {
	trauma = 0;
	/** Seconds trauma is held before it starts to decay (from fx:shake durationMs). */
	private hold = 0;
	private t = 0;
	readonly offset: Vec3 = { x: 0, y: 0, z: 0 };

	constructor(
		private readonly maxOffset: number,
		private readonly decayPerSecond = 2.2,
	) {}

	add(amount: number, holdSeconds = 0): void {
		this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
		this.hold = Math.max(this.hold, holdSeconds);
	}

	/** Advance by `dt` real seconds and write the offset, scaled by `multiplier` (0 = off). */
	update(dt: number, multiplier: number): Vec3 {
		this.t += dt;
		if (this.hold > 0) this.hold = Math.max(0, this.hold - dt);
		else this.trauma = Math.max(0, this.trauma - this.decayPerSecond * dt);
		const amp = this.maxOffset * this.trauma * this.trauma * Math.max(0, multiplier);
		if (amp === 0) {
			this.offset.x = this.offset.y = this.offset.z = 0;
			return this.offset;
		}
		const f = 38;
		this.offset.x = amp * noise(this.t * f, 0.0);
		this.offset.y = amp * 0.6 * noise(this.t * f, 17.3);
		this.offset.z = amp * noise(this.t * f, 41.9);
		return this.offset;
	}

	reset(): void {
		this.trauma = this.hold = 0;
		this.offset.x = this.offset.y = this.offset.z = 0;
	}
}

/** Cheap smooth 1D noise in [-1, 1]: a sum of incommensurate sines. */
function noise(t: number, seed: number): number {
	return (Math.sin(t + seed) * 0.6 + Math.sin(t * 1.73 + seed * 2.1) * 0.3 + Math.sin(t * 2.91 + seed * 3.7) * 0.1);
}

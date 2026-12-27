/** Metres between footfalls, as audio/ counts them (`STEP_LENGTH`). */
const STEP = 1.7;
/** How far into their stride they must be before the ground shows it. */
const FULL = 0.9;
/** From the middle of the heir to the foot that has just left the ground, metres: behind them and to its side. */
const BEHIND = 0.4;
const ASIDE = 0.16;

/** Where the heir's feet kick up the ground at full stride (#640): seen from in front or behind, it is the only sign of it. */
export class Footfalls {
	private run = 0;
	private side = 1;
	private was: { x: number; z: number } | null = null;

	/** `kick` hears each footfall. A leap (a door, a waystone) is no step. */
	step(at: { x: number; z: number }, stride: number, kick: (x: number, z: number) => void): void {
		const { was } = this;
		this.was = { x: at.x, z: at.z };
		if (!was || stride < FULL) {
			this.run = 0;
			return;
		}
		const [dx, dz] = [at.x - was.x, at.z - was.z];
		const far = Math.hypot(dx, dz);
		if (far === 0 || far > STEP) return;
		this.run += far;
		if (this.run < STEP) return;
		this.run %= STEP;
		this.side = -this.side;
		const [x, z] = [dx / far, dz / far];
		kick(at.x - x * BEHIND - z * ASIDE * this.side, at.z - z * BEHIND + x * ASIDE * this.side);
	}
}

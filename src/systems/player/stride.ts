/** Hitting their stride (#640): how the heir picks up speed on the way through rooms the family knows. */
export const STRIDE = {
	/** Top speed, as a share of the ordinary run. */
	pace: 1.25,
	/** Seconds of steady running before it starts, and how long it takes to build. */
	after: 1.5,
	/** Sooner where no enemy is left: there is nothing to run into, and a room is only two seconds or so across. */
	afterCleared: 0.8,
	build: 0.4,
	/** Seconds to lose it all. With the step an enemy's waking takes to be seen, under a tenth. */
	drop: 0.075,
	/** Seconds held up by a wall or a doorway before it counts as stopping. */
	stuck: 0.15,
} as const;

export interface StrideStep {
	/** The room is known and nothing in it wants the heir. */
	quiet: boolean;
	/** No enemy is left in the room. */
	cleared?: boolean;
	/** The stick is held all the way. */
	running: boolean;
	/** They got somewhere last step. */
	moved: boolean;
}

export class Stride {
	/** Seconds of steady running so far. */
	private ran = 0;
	private stuck = 0;
	/** 0 at the ordinary run, 1 at full stride. */
	amount = 0;

	/** Run speed, as a share of the ordinary one. */
	get pace(): number {
		return 1 + (STRIDE.pace - 1) * this.amount;
	}

	step(dt: number, { quiet, cleared, running, moved }: StrideStep): void {
		this.stuck = moved ? 0 : this.stuck + dt;
		this.ran = quiet && running && this.stuck < STRIDE.stuck ? this.ran + dt : 0;
		this.amount = this.ran === 0 ? Math.max(0, this.amount - dt / STRIDE.drop) : this.ran > (cleared ? STRIDE.afterCleared : STRIDE.after) || this.amount > 0 ? Math.min(1, this.amount + dt / STRIDE.build) : this.amount;
	}

	/** A dash, a swing or a blow: back to the ordinary run at once. */
	stop(): void {
		this.ran = this.stuck = this.amount = 0;
	}
}

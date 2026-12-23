/**
 * When the player seems lost (#571). Seconds are game time with the heir in the player's hands:
 * menus, cards, cinematics and fights don't count.
 */
export const LOST = {
	/** This long with nothing new and no headway, and the pointer shows. */
	seconds: 90,
	/** A blow, a wind-up or a hit is a fight for this long after it, and so is the end of a guardian's fight. */
	calm: 4,
};

/**
 * Decides when the pointer shows. Progress (a room nobody had seen, a seal, a find) takes it away and starts
 * the clock again. Headway, a room nearer the goal than any since, only starts the clock again while the
 * pointer is away: an heir walking back to where the last one fell isn't lost, and one following the pointer
 * through known rooms keeps it.
 */
export class LostTracker {
	private clock = 0;
	private fight = 0;
	private nearest = Infinity;
	private lost = false;
	private guardian = false;

	progress(): void {
		this.clock = 0;
		this.nearest = Infinity;
		this.lost = false;
	}

	/** A known room was entered, `steps` doors from the goal; null with no way to one. */
	entered(steps: number | null): void {
		if (steps === null || steps >= this.nearest) return;
		this.nearest = steps;
		if (!this.lost) this.clock = 0;
	}

	fought(): void {
		this.fight = LOST.calm;
	}

	/** A guardian's fight is one from start to end, however long it goes between blows. */
	guardianFight(on: boolean): void {
		this.guardian = on;
		this.fought();
	}

	/** One step of play. `inPlay`: the heir is in the player's hands. */
	update(dt: number, inPlay: boolean): void {
		if (!inPlay || this.guardian) return;
		if (this.fight > 0) {
			this.fight -= dt;
			return;
		}
		this.clock += dt;
		if (this.clock >= LOST.seconds) this.lost = true;
	}

	get showing(): boolean {
		return this.lost && !this.guardian && this.fight <= 0;
	}

	/** Seconds on the clock, for tests. */
	get seconds(): number {
		return this.clock;
	}
}

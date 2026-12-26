/** Real seconds the heir's fall is watched for before "<heir> has fallen" comes up. hud.css waits as long. */
export const FALL_SECONDS = 1.2;
/** Game speed while they fall. */
const SLOW = 0.25;
/** Real seconds from the blow until the colour starts to go, and until it is gone. */
const DRAIN = { from: 0.12, to: 0.95 } as const;

/** The heir's death (#637): time slows, and colour leaves everything but their red. Real time, so the blow's own pause is part of it. */
export class Fall {
	private at = Infinity;

	start(): void {
		this.at = 0;
	}

	/** The player pressed on: time runs again. The colour stays gone, as the veil is coming up over it. */
	hurry(): void {
		if (this.on) this.at = Math.max(this.at, FALL_SECONDS);
	}

	/** The next heir is here. */
	end(): void {
		this.at = Infinity;
	}

	update(realDt: number): void {
		this.at += realDt;
	}

	get on(): boolean {
		return this.at !== Infinity;
	}

	/** What to multiply game speed by. */
	get slow(): number {
		return this.at < FALL_SECONDS ? SLOW : 1;
	}

	/** How far the colour has gone, 0-1. */
	get drained(): number {
		if (!this.on) return 0;
		const u = Math.min(1, Math.max(0, (this.at - DRAIN.from) / (DRAIN.to - DRAIN.from)));
		return u * u * (3 - 2 * u);
	}
}

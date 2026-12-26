/** Pause frames that may be spent at once, and how many come back per real frame. */
const FULL = 11;
const REFILL = 0.2;
/** A pause worth having at all; also what a blow gets when the budget is spent. */
const LEAST = 1;

/**
 * Keeps hit pauses from piling up. Each blow asks for its frames; a lone blow gets them all, while a
 * flurry through a big group gets shorter and shorter ones, so the fight never turns to treacle.
 */
export class PauseBudget {
	private left = FULL;

	/** @param frames Asked for. Returns the frames to pause. */
	take(frames: number): number {
		if (frames <= 0) return 0;
		const given = Math.max(Math.min(frames, LEAST), Math.min(frames, Math.floor(this.left)));
		this.left = Math.max(0, this.left - given);
		return given;
	}

	update(realDt: number): void {
		this.left = Math.min(FULL, this.left + REFILL * realDt * 60);
	}
}

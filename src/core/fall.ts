/** Game speed from the killing blow until the next heir's card. */
export const FALL_SLOW = 0.25;
/** Seconds from the blow to that card, at normal game speed. With the blow's own pause, as long as the black screen it replaced. */
export const FALL_SECONDS = 1.85;
/** When each part starts and is done, in the same seconds. */
const NEAR = { from: 0.08, to: 0.95 } as const;
const DRAIN = { from: 0.12, to: 0.9 } as const;
const WORDS = { from: 1, to: 1.25 } as const;
const DARK = { from: 1.4, to: 1.85 } as const;
/** How long the colour takes to come back round the next heir. */
const WAKE = 1.1;

const ease = ({ from, to }: { from: number; to: number }, t: number): number => {
	const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
	return u * u * (3 - 2 * u);
};

/**
 * The clock of the heir's death (#637), read by every system that shows it. It counts real seconds times the game
 * speed setting, so it stands still while paused and a slowed game gives as much longer to watch.
 */
export class Fall {
	/** Seconds since the blow, or -1. */
	at = -1;
	private handed = false;
	/** Seconds since the next heir set out, or -1. */
	private woke = -1;

	start(): void {
		this.at = 0;
		this.handed = false;
		this.woke = -1;
	}

	/** The next heir's card is up: time runs again behind it. */
	handOver(): void {
		if (this.on) this.handed = true;
	}

	/** The next heir sets out, and the colour comes back from them outwards. */
	wake(): void {
		if (this.on) this.woke = 0;
		this.at = -1;
	}

	clear(): void {
		this.at = this.woke = -1;
	}

	update(dt: number): void {
		if (this.on) this.at += dt;
		// A room being built takes one long frame, which must not eat the colour's return.
		if (this.woke >= 0 && (this.woke += Math.min(dt, 1 / 30)) >= WAKE) this.woke = -1;
	}

	/** An heir lies fallen, and the next has not set out. */
	get on(): boolean {
		return this.at >= 0;
	}

	/** What to multiply game speed by. */
	get slow(): number {
		return this.on && !this.handed ? FALL_SLOW : 1;
	}

	/** How far the camera has come in, 0-1. */
	get near(): number {
		return ease(NEAR, this.at);
	}

	/** How much colour has left the picture, 0-1. */
	get drained(): number {
		return this.woke >= 0 ? 1 - ease({ from: 0, to: WAKE }, this.woke) : this.handed && this.on ? 1 : ease(DRAIN, this.at);
	}

	/** How far "<heir> has fallen" has come up, 0-1, and then the dark behind it. */
	get words(): number {
		return ease(WORDS, this.at);
	}

	get dark(): number {
		return ease(DARK, this.at);
	}
}

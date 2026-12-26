/**
 * Automatic quality step (#460): hold 60 fps on a mid-range phone by drawing
 * less when frames run long. Pure logic, no three.js; `renderer.ts` applies
 * the level it picks.
 */

/** One rung of the ladder, best first. */
export interface QualityLevel {
	/** Highest device pixel ratio drawn. */
	maxPixelRatio: number;
	/** The sun casts shadows. */
	shadows: boolean;
	/**
	 * How much of the atmosphere is drawn (#573): `full`; `glow`, without contact shade and sun shafts; or
	 * `plain`, without the glow round lamps either, and with smooth light. Every one keeps the room's mood, mist and lamps.
	 */
	air: AirLevel;
}

export type AirLevel = 'full' | 'glow' | 'plain';

/** Pixel ratio and the atmosphere's dearest passes first, the shadows last. */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
	{ maxPixelRatio: 2, shadows: true, air: 'full' },
	{ maxPixelRatio: 1.5, shadows: true, air: 'full' },
	{ maxPixelRatio: 1.5, shadows: true, air: 'glow' },
	{ maxPixelRatio: 1, shadows: true, air: 'glow' },
	{ maxPixelRatio: 1, shadows: true, air: 'plain' },
	{ maxPixelRatio: 1, shadows: false, air: 'plain' },
];

export interface QualityTuning {
	/** Frames in the rolling window. A decision needs a full one. */
	window: number;
	/** Frames ignored after a change, while the new size or shaders settle. */
	settle: number;
	/** Frames ignored at boot, while the first room builds and its shaders compile. */
	warmup: number;
	/** The window's 75th percentile above this many ms steps down. */
	slowMs: number;
	/** At or under this many ms for `upFrames` in a row steps back up. */
	fastMs: number;
	/** Frames of good windows before trying the level above again. */
	upFrames: number;
	/** A step down this many frames after a step up means the step up failed: that level is not tried again. */
	probeFrames: number;
	/** The rung a session starts on. It climbs from there once frames are on time. */
	start: number;
	/**
	 * Try the first rung again if the last one seems no faster, and stay there while that holds: frames held long by
	 * something else, such as a screen or a battery saver capped at 30 a second, gain nothing from drawing less.
	 */
	giveUp: boolean;
	/** A frame longer than this is a hitch or a hidden page, not a frame rate: dropped. Under the loop's 250 ms clamp. */
	ignoreMs: number;
}

/**
 * A phone: two seconds of frames over 20 ms (a missed 60 Hz frame reads 33 ms,
 * so this means a quarter of them are missed). Back up after ten seconds of
 * frames on time. It starts three rungs down, at one pixel a point and without contact shade
 * and shafts: a slow phone is smooth from the first room, and a fast one soon climbs.
 */
export const PHONE_TUNING: QualityTuning = { window: 120, settle: 30, warmup: 120, slowMs: 20, fastMs: 17.5, upFrames: 600, probeFrames: 900, start: 3, giveUp: false, ignoreMs: 200 };

/**
 * A desktop starts at its best and steps down after about three seconds with a
 * quarter of its frames late. The line stands just over the 20 ms of a 50 Hz
 * screen, which is on time at its own rate.
 */
export const DESKTOP_TUNING: QualityTuning = { ...PHONE_TUNING, slowMs: 21.5, start: 0, giveUp: true };

/** Which share of the window must be slow: the 75th percentile, so a lone hitch or two never counts. */
const PERCENTILE = 0.75;

export interface QualitySnapshot {
	level: number;
	maxPixelRatio: number;
	shadows: boolean;
	air: AirLevel;
	/** Effective pixel ratio on this screen. */
	pixelRatio: number;
	/** The window's 75th percentile frame time in ms, null until the window fills. */
	frameMs: number | null;
	/** Best level it may still step up to. */
	ceiling: number;
	phone: boolean;
}

/**
 * Picks a quality level from frame times. `frame(ms)` takes one rAF interval
 * and returns true when the level changed. Steps one rung at a time, skipping
 * rungs that change nothing on this screen (a pixel ratio of 1 already).
 */
export class QualityGovernor {
	level = 0;
	/** Best level allowed: raised past one that was tried again and failed, so it can't flap. */
	ceiling = 0;
	private readonly samples: number[] = [];
	private next = 0;
	private settleLeft = 0;
	private goodFrames = 0;
	/** Frames since the last step up, or -1 if the last step was down. */
	private sinceUp = -1;
	private lastP75: number | null = null;
	/** Where the first step down began and how long its frames took, on average: a refresh rate rounds single frames. */
	private from: { level: number; ms: number } | null = null;
	/** On trial at the rung it began from: how long the last rung's frames took just before. */
	private trial: number | null = null;
	/** Drawing less gains nothing here: how long frames take, for as long as that stays true. */
	private held: number | null = null;
	/** The trial failed, so the last rung is home until frames are good enough to climb. */
	private settled = false;

	constructor(
		private readonly devicePixelRatio: number,
		private readonly tuning: QualityTuning,
		readonly phone: boolean,
	) {
		this.settleLeft = tuning.warmup;
		this.level = tuning.start;
	}

	get current(): QualityLevel {
		return QUALITY_LEVELS[this.level]!;
	}

	pixelRatio(level = this.level): number {
		return Math.min(this.devicePixelRatio, QUALITY_LEVELS[level]!.maxPixelRatio);
	}

	frame(ms: number): boolean {
		if (this.sinceUp >= 0) this.sinceUp++;
		if (!(ms > 0) || ms > this.tuning.ignoreMs) return false;
		if (this.settleLeft > 0) {
			this.settleLeft--;
			return false;
		}
		const { window } = this.tuning;
		if (this.samples.length < window) this.samples.push(ms);
		else this.samples[this.next] = ms;
		this.next = (this.next + 1) % window;
		if (this.samples.length < window) return false;

		const p75 = percentile(this.samples, PERCENTILE);
		this.lastP75 = p75;
		if (p75 > this.tuning.slowMs) return this.stepDown();
		this.trial = this.held = null;
		if (p75 <= this.tuning.fastMs) {
			if (++this.goodFrames >= this.tuning.upFrames) return this.stepUp();
		} else {
			this.goodFrames = 0;
		}
		return false;
	}

	snapshot(): QualitySnapshot {
		const { maxPixelRatio, shadows, air } = this.current;
		return { level: this.level, maxPixelRatio, shadows, air, pixelRatio: this.pixelRatio(), frameMs: this.lastP75, ceiling: this.ceiling, phone: this.phone };
	}

	private stepDown(): boolean {
		const ms = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
		if (this.trial !== null) {
			// Both timed within seconds of each other, so in the same room.
			const last = this.trial;
			this.trial = null;
			if (ms > last * 1.1) {
				this.settled = true;
				return this.move(this.lowest());
			}
			this.held = ms;
		}
		if (this.held !== null) {
			// Clearly slower or faster than when it was held: another room, or the hold is over.
			if (Math.abs(ms - this.held) <= this.held * 0.15) return false;
			this.held = null;
			this.from = null;
		}
		this.from ??= { level: this.level, ms };
		const to = this.neighbour(1);
		if (to === null) {
			if (!this.tuning.giveUp || this.settled || this.from.level === this.level || ms < this.from.ms * 0.9) return false;
			this.trial = ms;
			return this.move(this.from.level);
		}
		// Slow again soon after a step up: that level doesn't hold here, so it isn't tried a third time.
		if (this.sinceUp >= 0 && this.sinceUp <= this.tuning.probeFrames) this.ceiling = Math.max(this.ceiling, to);
		this.sinceUp = -1;
		return this.move(to);
	}

	private stepUp(): boolean {
		const to = this.neighbour(-1);
		if (to === null || to < this.ceiling) {
			this.goodFrames = 0;
			return false;
		}
		this.sinceUp = 0;
		this.from = null;
		this.settled = false;
		return this.move(to);
	}

	private lowest(): number {
		return QUALITY_LEVELS.length - 1;
	}

	/** The next rung in `dir` (1 down, -1 up) that changes something here, or null. */
	private neighbour(dir: 1 | -1): number | null {
		const here = this.current;
		for (let i = this.level + dir; i >= 0 && i < QUALITY_LEVELS.length; i += dir) {
			const there = QUALITY_LEVELS[i]!;
			if (this.pixelRatio(i) !== this.pixelRatio() || there.shadows !== here.shadows || there.air !== here.air) return i;
		}
		return null;
	}

	private move(to: number): boolean {
		this.level = to;
		this.samples.length = 0;
		this.next = 0;
		this.goodFrames = 0;
		this.settleLeft = this.tuning.settle;
		return true;
	}
}

function percentile(values: readonly number[], p: number): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

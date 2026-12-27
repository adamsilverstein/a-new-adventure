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
	 * How much of the atmosphere is drawn (#573): `full`; `glow`, without contact shade and sun shafts; `plain`,
	 * without the glow round lamps either, and with smooth light; or `off`, three's own light straight to the canvas.
	 * All but the last keep the room's mood, mist and lamps.
	 */
	air: AirLevel;
}

export type AirLevel = 'full' | 'glow' | 'plain' | 'off';

/** Pixel ratio and the atmosphere's dearest passes first; the shadows and the painted light itself last. */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
	{ maxPixelRatio: 2, shadows: true, air: 'full' },
	{ maxPixelRatio: 1.5, shadows: true, air: 'full' },
	{ maxPixelRatio: 1.5, shadows: true, air: 'glow' },
	{ maxPixelRatio: 1, shadows: true, air: 'glow' },
	{ maxPixelRatio: 1, shadows: true, air: 'plain' },
	// Fewer pixels make up for what the shared shaders still cost over plain ones.
	{ maxPixelRatio: 0.8, shadows: false, air: 'off' },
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
	/** The first rung has to be earned with nearly every frame on time, and is lost for the session once it runs late. */
	earnTop: boolean;
	/** A frame longer than this is a hitch or a hidden page, not a frame rate: dropped. Under the loop's 250 ms clamp. */
	ignoreMs: number;
	/**
	 * The last rung has another light, which would jump in the middle of a room: it comes and goes at a door (#668),
	 * unless frames are over this many ms on average. Smooth play goes before the look: a boss fight has no door.
	 */
	hurryMs: number;
	/** Nor does it wait longer than this, in ms. */
	patienceMs: number;
}

/**
 * A phone: two seconds of frames over 20 ms (a missed 60 Hz frame reads 33 ms,
 * so this means a quarter of them are missed). Back up after ten seconds of
 * frames on time. It starts three rungs down, at one pixel a point and without contact shade
 * and shafts: a slow phone is smooth from the first room, and a fast one soon climbs.
 */
export const PHONE_TUNING: QualityTuning = { window: 120, settle: 30, warmup: 120, slowMs: 20, fastMs: 17.5, upFrames: 600, probeFrames: 900, start: 3, giveUp: false, earnTop: false, ignoreMs: 200, hurryMs: 22.2, patienceMs: 20_000 };

/**
 * A desktop starts one rung down, with the whole painted light at 1.5 pixels a point at most: the first rung costs
 * nearly twice the pixels, which a frame that is on time says nothing about, so it is tried once and kept only if it
 * holds. It steps down after about three seconds with a quarter of its frames late. The line stands just over the
 * 20 ms of a 50 Hz screen, which is on time at its own rate.
 */
export const DESKTOP_TUNING: QualityTuning = { ...PHONE_TUNING, slowMs: 21.5, start: 1, giveUp: true, earnTop: true };

/** Which share of the window must be slow: the 75th percentile, so a lone hitch or two never counts. */
const PERCENTILE = 0.75;
/** The share that must be on time to earn the first rung. */
const COMFORT = 0.95;
/** The first rung may take this many times as long as the rung below did: a 120 Hz screen isn't traded down to 60. */
const TOP_COST = 1.3;
/** Calm frames in a row before a step up: a fight has gaps in it. */
const CALM_FRAMES = 120;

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
 * Picks a quality level from frame times. `frame(ms, calm)` takes one rAF interval
 * and returns true when the level changed. It steps up only while the game is `calm`:
 * no fight, kneel or cutscene. Steps one rung at a time, or several down when frames are very long, skipping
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
	/** The rung a trial set off from, to go back to if it fails. */
	private triedAt = 0;
	/** Drawing less gains nothing here: how long frames take, for as long as that stays true. */
	private held: number | null = null;
	/** The trial failed, so the rung it set off from is home until frames are good enough to climb. */
	private settled = false;
	private calmFrames = CALM_FRAMES;
	/** Which way it would go across the last rung's edge at the next door, and whether it stands in one now. */
	private waiting: 'up' | 'down' | null = null;
	private atDoor = false;
	/** How long the last rung has waited for a door, ms, and whether that wait began as a failed step up. */
	private waited = 0;
	private failing = false;
	/** How long frames took on the rung below when the first was earned. */
	private earnedAt: number | null = null;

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

	frame(ms: number, calm = true): boolean {
		if (!(ms > 0)) return false;
		this.calmFrames = calm ? this.calmFrames + 1 : 0;
		if (this.sinceUp >= 0) this.sinceUp++;
		if (ms > this.tuning.ignoreMs) return false;
		if (this.settleLeft > 0) {
			this.settleLeft--;
			return false;
		}
		const { window } = this.tuning;
		if (this.samples.length < window) this.samples.push(ms);
		else this.samples[this.next] = ms;
		this.next = (this.next + 1) % window;
		if (this.samples.length < window) return false;

		const sorted = [...this.samples].sort((a, b) => a - b);
		const p75 = percentile(sorted, PERCENTILE);
		this.lastP75 = p75;
		const wasWaiting = this.waiting === 'down';
		this.waiting = null;
		const top = this.tuning.earnTop && this.level === 0 && this.earnedAt !== null ? this.earnedAt * TOP_COST : Infinity;
		if (p75 > Math.min(this.tuning.slowMs, top)) return this.stepDown(p75, wasWaiting ? ms : 0);
		this.waited = 0;
		this.trial = this.held = null;
		const earning = this.tuning.earnTop && this.neighbour(-1) === 0;
		if (p75 <= this.tuning.fastMs && (!earning || percentile(sorted, COMFORT) <= this.tuning.fastMs)) {
			if (++this.goodFrames >= this.tuning.upFrames && this.calmFrames >= CALM_FRAMES) return this.stepUp();
		} else {
			this.goodFrames = 0;
		}
		return false;
	}

	snapshot(): QualitySnapshot {
		const { maxPixelRatio, shadows, air } = this.current;
		return { level: this.level, maxPixelRatio, shadows, air, pixelRatio: this.pixelRatio(), frameMs: this.lastP75, ceiling: this.ceiling, phone: this.phone };
	}

	private stepDown(p75: number, passed = 0): boolean {
		const ms = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
		if (this.trial !== null) {
			// Both timed within seconds of each other, so in the same room.
			const last = this.trial;
			this.trial = null;
			if (ms > last * 1.1) {
				this.settled = true;
				return this.move(this.triedAt);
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
		// Slow again soon after a step up: that level doesn't hold here, so it isn't tried a third time.
		if (this.sinceUp >= 0 && this.sinceUp <= this.tuning.probeFrames) this.failing = true;
		this.waited += passed;
		const waits = to !== null && ms <= this.tuning.hurryMs && this.waited < this.tuning.patienceMs && this.waits(to);
		if (to === null || waits) {
			if (this.tuning.giveUp && !this.settled && this.from.level !== this.level && ms >= this.from.ms * 0.9) {
				this.trial = ms;
				this.triedAt = this.level;
				return this.move(Math.max(this.from.level, this.ceiling));
			}
			if (waits) this.waiting = 'down';
			return false;
		}
		if (this.failing || (this.tuning.earnTop && this.level === 0)) this.ceiling = Math.max(this.ceiling, to);
		this.sinceUp = -1;
		return this.move(this.below(to, Math.floor(p75 / this.tuning.slowMs) - 1));
	}

	private stepUp(): boolean {
		const to = this.neighbour(-1);
		if (to === null || to < this.ceiling) {
			this.goodFrames = 0;
			return false;
		}
		if (this.waits(to)) {
			this.waiting = 'up';
			return false;
		}
		this.sinceUp = 0;
		this.earnedAt = this.lastP75;
		this.from = null;
		this.settled = false;
		return this.move(to);
	}

	/** The heir has walked into another room: take a step that was waiting for a door. True when the level changed. */
	enterRoom(): boolean {
		const { waiting } = this;
		this.waiting = null;
		if (waiting === null || this.lastP75 === null) return false;
		this.atDoor = true;
		const moved = waiting === 'down' ? this.stepDown(this.lastP75) : this.stepUp();
		this.atDoor = false;
		return moved;
	}

	/** Whether a step to `to` changes the kind of light, and has to wait for a door. */
	private waits(to: number): boolean {
		return !this.atDoor && (this.current.air === 'off') !== (QUALITY_LEVELS[to]!.air === 'off');
	}

	/**
	 * `more` rungs further down than `to`. Frames twice too long skip one, three times too long two: no rung saves
	 * so much that one skipped would have held, and a very slow machine waits seconds for each window to fill.
	 */
	private below(to: number, more: number): number {
		for (let i = 0; i < more; i++) to = this.neighbour(1, to) ?? to;
		return to;
	}

	/** The next rung in `dir` (1 down, -1 up) of `from` that changes something here, or null. */
	private neighbour(dir: 1 | -1, from = this.level): number | null {
		const here = QUALITY_LEVELS[from]!;
		for (let i = from + dir; i >= 0 && i < QUALITY_LEVELS.length; i += dir) {
			const there = QUALITY_LEVELS[i]!;
			if (this.pixelRatio(i) !== this.pixelRatio(from) || there.shadows !== here.shadows || there.air !== here.air) return i;
		}
		return null;
	}

	private move(to: number): boolean {
		this.level = to;
		this.samples.length = 0;
		this.next = 0;
		this.goodFrames = 0;
		this.waited = 0;
		this.failing = false;
		this.settleLeft = this.tuning.settle;
		return true;
	}
}

function percentile(sorted: readonly number[], p: number): number {
	return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

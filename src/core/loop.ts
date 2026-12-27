import { Fall } from './fall';

/**
 * Fixed-timestep loop. Simulation runs at `stepHz` in scaled game time; render
 * runs once per animation frame with an interpolation alpha.
 *
 * Time scale = settings game speed x slow motion x hit-stop. Hit-stop freezes the simulation
 * for N fixed steps of real time while rendering (and juice) keep going.
 */
export interface LoopCallbacks {
	/** Called before each batch of fixed steps; latch input here. */
	/** `nowMs` is the frame's own time, uncapped; a hand-stepped frame has none. */
	beginFrame?(realDtMs: number, nowMs?: number): void;
	/** Fixed simulation step, in scaled seconds. */
	step(dt: number): void;
	/** Render with interpolation alpha in [0, 1) and real elapsed seconds. */
	render(alpha: number, realDt: number): void;
}

/** Game speed during `GameTime.linger`. */
export const LINGER_SLOW = 0.35;

export class GameTime {
	/** Seconds per fixed step at 1x speed. */
	readonly fixedDt: number;
	/** Game-speed multiplier from settings (0.25-1.5). */
	speed = 1;
	/** The heir's death, which slows time on top of `speed`. juice/ starts and ends it. */
	readonly fall = new Fall();
	/** Simulation time elapsed, scaled, in seconds. */
	elapsed = 0;
	/** Fixed steps simulated so far. */
	tick = 0;
	private hitStopRemaining = 0;
	/** Seconds of `linger` left. */
	private lingering = 0;

	constructor(stepHz = 60) {
		this.fixedDt = 1 / stepHz;
	}

	/** Freeze simulation for `frames` fixed steps (2-4 for a hit). Overlapping calls take the longest. */
	hitStop(frames: number): void {
		this.hitStopRemaining = Math.max(this.hitStopRemaining, frames * this.fixedDt);
	}

	/** Slow motion on top of `speed`, 0-1. Steps taken by hand ignore it, as they do `speed`. */
	get slow(): number {
		return Math.min(this.fall.slow, this.lingering > 0 ? LINGER_SLOW : 1);
	}

	/** Slow the game for `seconds` of real time at normal game speed, for a moment worth watching. Overlapping calls take the longest. */
	linger(seconds: number): void {
		this.lingering = Math.max(this.lingering, seconds);
	}

	/** Count `linger` down. It holds through a hit pause, so the pause doesn't eat it. */
	passLinger(realSeconds: number): void {
		// Never up: a clock that jumps back must not start one.
		if (!this.inHitStop) this.lingering = Math.max(0, this.lingering - Math.max(0, realSeconds));
	}

	get inHitStop(): boolean {
		return this.hitStopRemaining > 0;
	}

	/** Consume real seconds of hit-stop; returns real seconds left over for simulation. */
	consumeHitStop(realSeconds: number): number {
		if (this.hitStopRemaining <= 0) return realSeconds;
		const used = Math.min(this.hitStopRemaining, realSeconds);
		this.hitStopRemaining -= used;
		return realSeconds - used;
	}

	/** Spend one whole step of hit-stop, for steps taken by hand. What rounding leaves of the last one is no pause, and would cost a step of its own. */
	stepHitStop(): void {
		const left = this.hitStopRemaining - this.fixedDt;
		this.hitStopRemaining = left < 1e-9 ? 0 : left;
	}
}

export class FixedLoop {
	private accumulator = 0;
	private lastMs: number | null = null;
	private rafId = 0;
	private running = false;
	/** Cap on real time simulated per frame, so a backgrounded tab doesn't spiral. */
	maxFrameSeconds = 0.25;

	constructor(
		readonly time: GameTime,
		private readonly callbacks: LoopCallbacks,
	) {}

	start(): void {
		if (this.running) return;
		this.running = true;
		const frame = (now: number) => {
			if (!this.running) return;
			// Schedule first so one system's exception doesn't freeze the game.
			this.rafId = requestAnimationFrame(frame);
			try {
				this.advance(now);
			} catch (err) {
				console.error('Frame failed', err);
			}
		};
		this.rafId = requestAnimationFrame(frame);
	}

	stop(): void {
		this.running = false;
		cancelAnimationFrame(this.rafId);
		this.lastMs = null;
	}

	/** Advance to timestamp `nowMs`. Public so tests can drive the loop without rAF. */
	advance(nowMs: number): void {
		const realDt = this.lastMs === null ? 0 : Math.min((nowMs - this.lastMs) / 1000, this.maxFrameSeconds);
		this.lastMs = nowMs;
		this.callbacks.beginFrame?.(realDt * 1000, nowMs);

		this.time.fall.update(realDt * this.time.speed);
		this.time.passLinger(realDt * this.time.speed);
		const simReal = this.time.consumeHitStop(realDt);
		this.accumulator += simReal * this.time.speed * this.time.slow;
		const dt = this.time.fixedDt;
		while (this.accumulator >= dt) {
			this.callbacks.step(dt);
			this.time.elapsed += dt;
			this.time.tick++;
			this.accumulator -= dt;
			// A hit-stop requested mid-batch freezes now, with no catch-up burst afterwards.
			if (this.time.inHitStop) {
				this.accumulator = Math.min(this.accumulator, dt * 0.999);
				break;
			}
		}
		this.callbacks.render(this.accumulator / dt, realDt);
	}

	/** Run `steps` fixed steps immediately. For tests and the debug hook. Hit-stop frames count as steps. */
	stepN(steps: number): void {
		for (let i = 0; i < steps; i++) {
			this.callbacks.beginFrame?.(this.time.fixedDt * 1000);
			if (this.time.inHitStop) {
				this.time.stepHitStop();
				continue;
			}
			this.callbacks.step(this.time.fixedDt);
			this.time.elapsed += this.time.fixedDt;
			this.time.tick++;
		}
		this.callbacks.render(0, 0);
	}
}

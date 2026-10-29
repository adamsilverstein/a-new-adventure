import { BPM, LOOP_BEATS, PASS_CYCLE, type ScoreEvent } from './score';

/** A score event placed on the context clock. */
export interface Scheduled {
	event: ScoreEvent;
	/** Context seconds. */
	time: number;
	/** Seconds. */
	duration: number;
	pass: number;
}

/** Falling further behind than this (a hidden tab, a long hitch) skips ahead instead of playing a pile of late notes. */
const RESYNC_SECONDS = 0.25;

/**
 * Walks every stem of the score on one clock. All layers share one event list
 * and one position, so they can't drift apart: after a stall, `due` jumps the
 * whole score forward to the next note at or after now.
 */
export class Sequencer {
	readonly beatSeconds: number;
	readonly loopSeconds: number;
	private loopStart = 0;
	private pass = 0;
	private index = 0;
	private started = false;

	constructor(
		private readonly events: ScoreEvent[],
		bpm = BPM,
		loopBeats = LOOP_BEATS,
	) {
		this.beatSeconds = 60 / bpm;
		this.loopSeconds = loopBeats * this.beatSeconds;
	}

	start(at: number): void {
		this.loopStart = at;
		this.pass = 0;
		this.index = 0;
		this.started = true;
	}

	/** Events starting before `now + horizon`, each returned once. */
	due(now: number, horizon: number): Scheduled[] {
		if (!this.started || !this.events.length) return [];
		if (this.nextTime() < now - RESYNC_SECONDS) this.resync(now);
		const out: Scheduled[] = [];
		while (this.nextTime() < now + horizon) {
			const event = this.events[this.index]!;
			if (!event.passes || event.passes.includes(this.pass % PASS_CYCLE)) {
				out.push({ event, time: this.nextTime(), duration: event.dur * this.beatSeconds, pass: this.pass });
			}
			this.advance();
		}
		return out;
	}

	/** Where the score is at `now`: pass and beat within it. */
	position(now: number): { pass: number; beat: number } {
		const into = Math.max(0, now - this.loopStart);
		const passes = Math.floor(into / this.loopSeconds);
		return { pass: this.pass + passes, beat: (into - passes * this.loopSeconds) / this.beatSeconds };
	}

	private nextTime(): number {
		return this.loopStart + this.events[this.index]!.beat * this.beatSeconds;
	}

	private advance(): void {
		this.index++;
		if (this.index < this.events.length) return;
		this.index = 0;
		this.pass++;
		this.loopStart += this.loopSeconds;
	}

	/** Skip whole passes, then events, until the next one is at or after `now`. */
	private resync(now: number): void {
		const behind = Math.floor((now - this.loopStart) / this.loopSeconds);
		if (behind > 0) {
			this.pass += behind;
			this.loopStart += behind * this.loopSeconds;
			this.index = 0;
		}
		while (this.nextTime() < now) this.advance();
	}
}

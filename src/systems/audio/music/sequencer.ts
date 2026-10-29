import { LOOP_BEATS, SCORE, secondsPerBeat, STEMS, type NoteEvent, type StemId } from './score';

/** How far ahead notes are handed to WebAudio. Long enough to ride out a slow frame. */
export const LOOKAHEAD = 0.3;

export interface ScheduledNote {
	stem: StemId;
	/** Context time the note starts. */
	time: number;
	/** Absolute beat since the music started: the shared clock every stem reads. */
	beat: number;
	note: NoteEvent;
	/** Which pass through the loop, for alternate-loop notes and the key. */
	loop: number;
}

/**
 * The one clock for every stem. `update(now)` returns the notes that start
 * before `now + LOOKAHEAD` and haven't been handed out yet, for the stems that
 * are audible. A stem that fades in picks up mid-loop on the same beat grid,
 * so stems never drift apart. If the clock falls behind (a background tab, a
 * long pause in frames), it skips ahead to the next beat instead of
 * playing the backlog in a burst.
 */
export class Sequencer {
	/** Beats handed out so far: every note before this beat is scheduled or skipped. */
	cursor = 0;
	/** Beats skipped after falling behind, for the debug hook. */
	skipped = 0;
	readonly spb: number;

	constructor(
		readonly start: number,
		bpm?: number,
		private readonly score: Record<StemId, readonly NoteEvent[]> = SCORE,
	) {
		this.spb = secondsPerBeat(bpm);
	}

	/** Beat position of context time `t`. */
	beatAt(t: number): number {
		return (t - this.start) / this.spb;
	}

	timeOf(beat: number): number {
		return this.start + beat * this.spb;
	}

	update(now: number, audible: (stem: StemId) => boolean = () => true): ScheduledNote[] {
		const nowBeat = this.beatAt(now);
		if (nowBeat > this.cursor + 1) {
			const next = Math.ceil(nowBeat);
			this.skipped += next - this.cursor;
			this.cursor = next;
		}
		const until = this.beatAt(now + LOOKAHEAD);
		if (until <= this.cursor) return [];
		const out: ScheduledNote[] = [];
		for (const stem of STEMS) {
			if (!audible(stem)) continue;
			for (const s of notesBetween(this.score[stem], this.cursor, until)) out.push({ stem, time: this.timeOf(s.beat), ...s });
		}
		this.cursor = until;
		return out.sort((a, b) => a.time - b.time);
	}
}

/** Notes of one stem's loop that start in [from, to) beats, across loop boundaries. */
export function notesBetween(events: readonly NoteEvent[], from: number, to: number): { beat: number; note: NoteEvent; loop: number }[] {
	const out: { beat: number; note: NoteEvent; loop: number }[] = [];
	for (let loop = Math.floor(from / LOOP_BEATS); loop * LOOP_BEATS < to; loop++) {
		const base = loop * LOOP_BEATS;
		for (const note of events) {
			const beat = base + note.beat;
			if (beat < from || beat >= to) continue;
			if (note.loops !== undefined && loop % 2 !== note.loops) continue;
			out.push({ beat, note, loop });
		}
	}
	return out;
}

import { describe, expect, it } from 'vitest';
import { scoreNotes } from '.';
import { MAX_NOTES } from '../string-bank';
import { themeStats } from './describe';
import { BARS, BEATS_PER_BAR, CHORDS, LOOP_BEATS, SCORE, SECTION_BARS, sectionAt, secondsPerBeat, STEMS, TUNES, type NoteEvent } from './score';
import { notesBetween } from './sequencer';

const SECTION_BEATS = SECTION_BARS * BEATS_PER_BAR;
/** A stem's notes in one section (0, 1, 2), with beats counted from the section's start. */
const section = (stem: readonly NoteEvent[], s: number) =>
	stem.filter((n) => Math.floor(n.beat / SECTION_BEATS) === s).map((n) => ({ ...n, beat: n.beat - s * SECTION_BEATS }));
const pitchClass = (note: number) => ((note % 12) + 12) % 12;

describe('the arrangement (#257)', () => {
	it('runs two minutes to the sample before it repeats', () => {
		expect(BARS).toBe(48);
		expect(CHORDS).toHaveLength(BARS);
		const seconds = LOOP_BEATS * secondsPerBeat();
		expect(seconds).toBeCloseTo(120, 9);
		for (const rate of [44100, 48000]) expect(Math.round(seconds * rate)).toBe(120 * rate);
		expect([0, 15, 16, 31, 32, 47, 48].map(sectionAt)).toEqual(['A', 'A', 'B', 'B', "A'", "A'", 'A']);
	});

	it('keeps every note inside the loop, so nothing hangs over the repeat', () => {
		for (const id of STEMS) {
			expect(SCORE[id].length).toBeGreaterThan(0);
			for (const n of SCORE[id]) {
				expect(n.beat).toBeGreaterThanOrEqual(0);
				// The river's trailing note has always been written a beat over the bar line.
				expect(n.beat + n.dur).toBeLessThanOrEqual(LOOP_BEATS + (id === 'river' ? 1 : 0));
			}
		}
	});

	it('never asks a stem for the same note twice at once', () => {
		for (const id of STEMS) {
			const seen = new Set<string>();
			for (const n of SCORE[id]) {
				const key = `${n.beat}:${n.note}:${n.drum ?? n.inst ?? ''}`;
				expect(seen.has(key), `${id} ${key}`).toBe(false);
				seen.add(key);
			}
		}
	});

	it('repeats exactly, loop after loop, and not before', () => {
		for (const id of STEMS) {
			const first = notesBetween(SCORE[id], 0, LOOP_BEATS);
			const second = notesBetween(SCORE[id], LOOP_BEATS, 2 * LOOP_BEATS);
			expect(second.map((n) => ({ ...n, beat: n.beat - LOOP_BEATS, loop: 0 }))).toEqual(first);
		}
		const tune = [0, 1, 2].map((s) => JSON.stringify(section(SCORE.melody, s)));
		expect(new Set(tune).size).toBe(3);
		expect(JSON.stringify(section(SCORE.waltz, 0))).not.toBe(JSON.stringify(section(SCORE.waltz, 2)));
	});

	it('keeps the A theme as it was', () => {
		const a = section(SCORE.melody, 0);
		// The heirloom motif: sol, mi, la, sol, high do.
		expect(a.slice(0, 5).map((n) => n.note + 12)).toEqual([7, 4, 9, 7, 12]);
		expect(a).toHaveLength(38);
		expect(a.every((n) => n.loops === undefined)).toBe(true);
	});

	it("brings A back with its first half an octave down and thinned, and its second half untouched", () => {
		const a = section(SCORE.melody, 0);
		const back = section(SCORE.melody, 2);
		const half = SECTION_BEATS / 2;
		expect(back.filter((n) => n.beat >= half)).toEqual(a.filter((n) => n.beat >= half));
		expect(back.slice(0, 5).map((n) => n.note)).toEqual(a.slice(0, 5).map((n) => n.note - 12));
		const low = back.filter((n) => n.beat < half);
		expect(low.length).toBeLessThan(a.filter((n) => n.beat < half).length);
		// Every low note is one of A's, an octave down, on the same beat.
		for (const n of low) expect(a.some((m) => m.beat === n.beat && m.note - 12 === n.note)).toBe(true);
	});

	it('gives B different intervals, rhythm and register from A', () => {
		const a = themeStats(TUNES.A);
		const b = themeStats(TUNES.B, TUNES.A);
		expect(b.sharedBars).toBe(0);
		// Half as busy, and it leaves room: a silent bar and entries after the beat.
		expect(b.notes).toBeLessThan(a.notes * 0.65);
		expect(a.restBars).toBe(0);
		expect(b.restBars).toBeGreaterThanOrEqual(1);
		expect(a.offBeatEntries).toBe(0);
		expect(b.offBeatEntries).toBeGreaterThanOrEqual(4);
		expect(b.meanBeats).toBeGreaterThan(a.meanBeats * 1.2);
		// Lower, and falling by step where A leaps upward.
		expect(b.meanNote).toBeLessThan(a.meanNote - 4);
		expect(b.highest).toBeLessThan(a.highest);
		expect(b.falling).toBeGreaterThan(b.rising);
		expect(b.steps / b.intervals).toBeGreaterThan(a.steps / a.intervals);
		expect(b.longestSharedRun).toBeLessThanOrEqual(3);
	});

	it('writes the second guitar a third or more from the tune, on a chord tone, resting where the tune rests', () => {
		for (const s of [0, 1, 2]) {
			const tune = s === 1 ? TUNES.B : TUNES.A;
			const line = section(SCORE.harmony, s);
			const bars = new Set(tune.map(([bar]) => bar - 1));
			expect(new Set(line.map((n) => Math.floor(n.beat / BEATS_PER_BAR)))).toEqual(bars);
			for (const n of line) {
				const bar = Math.floor(n.beat / BEATS_PER_BAR);
				const chord = CHORDS[s * SECTION_BARS + bar]!;
				expect(chord.map(pitchClass)).toContain(pitchClass(n.note));
				const first = tune.find(([b]) => b === bar + 1)!;
				const gap = n.note - (first[2] - 12);
				expect(Math.abs(gap)).toBeGreaterThanOrEqual(3);
				expect(Math.abs(gap)).toBeLessThanOrEqual(9);
				expect(Math.sign(gap)).toBe(s === 1 ? 1 : -1);
			}
		}
	});

	it('fits one key of guitar notes in the string bank with the cues', () => {
		const notes = [...scoreNotes(0).values()].reduce((n, set) => n + set.size, 0);
		// About 20 cue notes share the bank; past its limit, notes are dropped and rendered again inline.
		expect(notes).toBeLessThanOrEqual(MAX_NOTES - 24);
	});
});

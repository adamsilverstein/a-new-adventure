import type { TuneNote } from './score';

/**
 * What a tune is made of, for comparing two themes by their notes (#257):
 * the listening pack's index and the tests use it. Not part of the game.
 */
export interface ThemeStats {
	notes: number;
	/** Bars with no note starting in them. */
	restBars: number;
	/** Bars whose first note comes after the downbeat. */
	offBeatEntries: number;
	/** Average note length, in beats. */
	meanBeats: number;
	/** Average pitch, lowest and highest, in semitones from C5 as written. */
	meanNote: number;
	lowest: number;
	highest: number;
	/** Moves between one note and the next: how many there are, by direction, and how many are a step (one or two semitones). */
	intervals: number;
	rising: number;
	falling: number;
	steps: number;
	/** How often each interval comes up, in semitones (negative is down). */
	intervalCounts: Record<string, number>;
	/** How often each note length comes up, in beats. */
	lengthCounts: Record<string, number>;
	/** Bars identical to the same bar of `against` (the A tune unless told otherwise). */
	sharedBars: number;
	/** The longest run of intervals that also appears in `against`. */
	longestSharedRun: number;
}

const tally = (values: number[]): Record<string, number> => {
	const out: Record<string, number> = {};
	for (const v of [...values].sort((a, b) => a - b)) out[v] = (out[v] ?? 0) + 1;
	return out;
};

const moves = (tune: readonly TuneNote[]): number[] => tune.slice(1).map((n, i) => n[2] - tune[i]![2]);

/** Length of the longest run of values found in both lists. */
function sharedRun(a: number[], b: number[]): number {
	let best = 0;
	for (let i = 0; i < a.length; i++) {
		for (let j = 0; j < b.length; j++) {
			let k = 0;
			while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
			best = Math.max(best, k);
		}
	}
	return best;
}

export function themeStats(tune: readonly TuneNote[], against: readonly TuneNote[] = tune, bars = 16): ThemeStats {
	const byBar = (t: readonly TuneNote[], bar: number) => t.filter((n) => n[0] === bar);
	const each = Array.from({ length: bars }, (_, i) => i + 1);
	const steps = moves(tune);
	const round = (v: number) => Math.round(v * 100) / 100;
	return {
		notes: tune.length,
		restBars: each.filter((bar) => byBar(tune, bar).length === 0).length,
		offBeatEntries: each.filter((bar) => byBar(tune, bar).length > 0 && Math.min(...byBar(tune, bar).map((n) => n[1])) > 0).length,
		meanBeats: round(tune.reduce((sum, n) => sum + n[3], 0) / tune.length),
		meanNote: round(tune.reduce((sum, n) => sum + n[2], 0) / tune.length),
		lowest: Math.min(...tune.map((n) => n[2])),
		highest: Math.max(...tune.map((n) => n[2])),
		intervals: steps.length,
		rising: steps.filter((s) => s > 0).length,
		falling: steps.filter((s) => s < 0).length,
		steps: steps.filter((s) => Math.abs(s) === 1 || Math.abs(s) === 2).length,
		intervalCounts: tally(steps),
		lengthCounts: tally(tune.map((n) => n[3])),
		sharedBars: against === tune ? 0 : each.filter((bar) => byBar(tune, bar).length > 0 && JSON.stringify(byBar(tune, bar).map((n) => n.slice(1))) === JSON.stringify(byBar(against, bar).map((n) => n.slice(1)))).length,
		longestSharedRun: against === tune ? 0 : sharedRun(steps, moves(against)),
	};
}

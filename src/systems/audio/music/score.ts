/**
 * The village theme as note data. One 16-bar loop in 3/4, a slow lullaby
 * waltz, written in C and transposed to the generation's key at play time
 * (the same key as the heirloom chime, so the chime sits inside the music).
 * Notes are semitones from C5.
 */

export const BPM = 84;
export const BEATS_PER_BAR = 3;
export const BARS = 16;
export const LOOP_BEATS = BARS * BEATS_PER_BAR;

/** The stems, all on one clock. Game state only moves their gains. */
export type StemId = 'pad' | 'melody' | 'waltz' | 'explore' | 'combat';
export const STEMS: readonly StemId[] = ['pad', 'melody', 'waltz', 'explore', 'combat'];

/** A note in the loop. `beat` counts from the loop's start; `dur` is in beats. */
export interface NoteEvent {
	beat: number;
	note: number;
	dur: number;
	vel: number;
	/** Percussion voice, for the combat stem. */
	drum?: 'kick' | 'tom' | 'shaker';
	/** Only on alternate loops (0 = even, 1 = odd), so the tune breathes. */
	loops?: 0 | 1;
}

/** Chord per bar, as semitones from C4 (root first). */
const C = [-12, -8, -5];
const Am = [-15, -12, -8];
const F = [-7, -3, 0];
const G = [-5, -1, 2];
const Em = [-8, -5, -1];
const Dm = [-10, -7, -3];
export const CHORDS: readonly (readonly number[])[] = [C, C, F, G, Am, Em, F, G, Am, Em, F, C, Dm, G, C, G];

/**
 * The tune, [bar, beat in bar, note, beats]. It opens on the heirloom motif
 * (sol, mi, la, sol, high do) and quotes it again in bar 15, so the chime
 * and the music read as one family piece.
 */
const TUNE: [number, number, number, number][] = [
	[1, 0, 7, 1], [1, 1, 4, 1], [1, 2, 9, 1],
	[2, 0, 7, 2], [2, 2, 12, 1],
	[3, 0, 9, 2], [3, 2, 12, 1],
	[4, 0, 11, 1], [4, 1, 9, 1], [4, 2, 7, 1],
	[5, 0, 12, 2], [5, 2, 9, 1],
	[6, 0, 7, 2], [6, 2, 4, 1],
	[7, 0, 5, 1], [7, 1, 9, 1], [7, 2, 12, 1],
	[8, 0, 11, 3],
	[9, 0, 4, 1], [9, 1, 9, 1], [9, 2, 12, 1],
	[10, 0, 11, 2], [10, 2, 7, 1],
	[11, 0, 9, 1], [11, 1, 12, 1], [11, 2, 16, 1],
	[12, 0, 16, 2], [12, 2, 12, 1],
	[13, 0, 14, 1], [13, 1, 12, 1], [13, 2, 9, 1],
	[14, 0, 11, 2], [14, 2, 14, 1],
	[15, 0, 7, 1], [15, 1, 4, 1], [15, 2, 9, 1],
	[16, 0, 7, 2], [16, 2, 2, 1],
];

const at = (bar: number, beat: number) => (bar - 1) * BEATS_PER_BAR + beat;

/** Music box tune. On odd loops the first half rests, so over 15 minutes it isn't always singing. */
const melody: NoteEvent[] = TUNE.map(([bar, beat, note, dur]) => ({
	beat: at(bar, beat),
	note,
	dur,
	vel: beat === 0 ? 1 : 0.8,
	...(bar <= 8 ? { loops: 0 as const } : {}),
}));

/** Soft pad: the chord held for the bar. */
const pad: NoteEvent[] = CHORDS.flatMap((chord, i) => chord.map((note) => ({ beat: at(i + 1, 0), note, dur: BEATS_PER_BAR, vel: 0.8 })));

/** Plucked oom-pah-pah: the root low on one, the upper chord on two and three. */
const waltz: NoteEvent[] = CHORDS.flatMap((chord, i) => [
	{ beat: at(i + 1, 0), note: chord[0]! - 12, dur: 1, vel: 1 },
	{ beat: at(i + 1, 1), note: chord[1]!, dur: 0.6, vel: 0.55 },
	{ beat: at(i + 1, 1), note: chord[2]!, dur: 0.6, vel: 0.5 },
	{ beat: at(i + 1, 2), note: chord[1]!, dur: 0.6, vel: 0.5 },
	{ beat: at(i + 1, 2), note: chord[2]!, dur: 0.6, vel: 0.45 },
]);

/**
 * Forest exploration: a rippling pluck arpeggio in eighths, up and back down
 * the chord, with a high tine echo every other bar.
 */
const explore: NoteEvent[] = CHORDS.flatMap((chord, i) => {
	const shape = [chord[0]!, chord[1]!, chord[2]!, chord[0]! + 12, chord[2]!, chord[1]!];
	const notes: NoteEvent[] = shape.map((note, k) => ({ beat: at(i + 1, k / 2), note, dur: 0.5, vel: k === 0 ? 0.9 : 0.6 }));
	if (i % 2 === 1) notes.push({ beat: at(i + 1, 1.5), note: chord[1]! + 24, dur: 1.5, vel: 0.5 });
	return notes;
});

/** Light percussion and a pulsing bass: frame drum on one, tom on the and-of-two, shaker eighths. */
const combat: NoteEvent[] = CHORDS.flatMap((chord, i) => [
	{ beat: at(i + 1, 0), note: 0, dur: 0.5, vel: 1, drum: 'kick' as const },
	{ beat: at(i + 1, 1.5), note: 0, dur: 0.5, vel: 0.7, drum: 'tom' as const },
	...[0, 0.5, 1, 1.5, 2, 2.5].map((b) => ({ beat: at(i + 1, b), note: 0, dur: 0.25, vel: b % 1 === 0 ? 0.5 : 0.8, drum: 'shaker' as const })),
	...[0, 1, 2].map((b) => ({ beat: at(i + 1, b), note: chord[0]! - 24, dur: 0.8, vel: b === 0 ? 1 : 0.7 })),
]);

export const SCORE: Record<StemId, readonly NoteEvent[]> = { pad, melody, waltz, explore, combat };

export const secondsPerBeat = (bpm = BPM) => 60 / bpm;

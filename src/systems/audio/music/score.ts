/**
 * The score as note data: a slow lullaby waltz in 3/4, written in C and
 * transposed to the generation's key at play time (the same key as the
 * heirloom chime, so the chime sits inside the music). Notes are semitones
 * from C5. Since #262 it's fingerpicked on guitars, with fewer and slower
 * notes than the marimba waltz before it, so it has room to ring.
 *
 * Since #257 it runs three 16-bar sections before it repeats, two minutes
 * in all: the village theme (A), a lower, sparser theme over open chords
 * (B), and A again with its first half an octave down (A').
 */

export const BPM = 72;
export const BEATS_PER_BAR = 3;
/** Bars in one section of the form. */
export const SECTION_BARS = 16;
export const SECTIONS = ['A', 'B', "A'"] as const;
export type SectionId = (typeof SECTIONS)[number];
export const BARS = SECTION_BARS * SECTIONS.length;
export const LOOP_BEATS = BARS * BEATS_PER_BAR;

/**
 * The stems, all on one clock. Game state only moves their gains. New stems
 * go at the end: a render draws its scatter in this order.
 */
export type StemId = 'pad' | 'melody' | 'waltz' | 'explore' | 'river' | 'combat' | 'harmony' | 'descant' | 'wounded';
export const STEMS: readonly StemId[] = ['pad', 'melody', 'waltz', 'explore', 'river', 'combat', 'harmony', 'descant', 'wounded'];

/** A note in the loop. `beat` counts from the loop's start; `dur` is in beats. */
export interface NoteEvent {
	beat: number;
	note: number;
	dur: number;
	vel: number;
	/** Percussion voice, for the combat stem. */
	drum?: 'kick' | 'tom' | 'shaker';
	/** A struck instrument supporting the guitars, instead of the stem's own. */
	inst?: 'mbira' | 'marimba';
	/** Only on alternate loops (0 = even, 1 = odd). */
	loops?: 0 | 1;
}

/** A bar's chord, as semitones from C4 (root first). */
type Chord = readonly number[];
const C = [-12, -8, -5];
const Am = [-15, -12, -8];
const F = [-7, -3, 0];
const G = [-5, -1, 2];
const Em = [-8, -5, -1];
const Dm = [-10, -7, -3];
/** Open chords for the B theme: a second where the third would be, so neither major nor minor. */
const Asus = [-15, -13, -8];
const Dsus = [-10, -8, -3];

const A_CHORDS: readonly Chord[] = [C, C, F, G, Am, Em, F, G, Am, Em, F, C, Dm, G, C, G];
/** B stays on a chord for two bars at a time and leans on A and D, the minor side of the key. */
const B_CHORDS: readonly Chord[] = [Asus, Asus, F, F, Dsus, Dm, Am, Em, F, F, C, G, Dm, Asus, Em, G];
const SECTION_CHORDS: Record<SectionId, readonly Chord[]> = { A: A_CHORDS, B: B_CHORDS, "A'": A_CHORDS };

/** Chord per bar of the whole form. */
export const CHORDS: readonly Chord[] = SECTIONS.flatMap((id) => SECTION_CHORDS[id]);

/** A tune note: [bar in the section, beat in bar, note, beats]. */
export type TuneNote = readonly [number, number, number, number];

/**
 * The A tune. It opens on the heirloom motif (sol, mi, la, sol, high do)
 * and quotes it again in bar 15, so the chime and the music read as one
 * family piece.
 */
const A_TUNE: readonly TuneNote[] = [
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

/**
 * The B theme (#257), a fourth to a fifth under A and about half as busy.
 * Where A starts every bar on the beat and climbs, B comes in after the
 * beat, falls by step, holds, and leaves bar 4 empty.
 */
const B_TUNE: readonly TuneNote[] = [
	[1, 1, 4, 2],
	[2, 0, 2, 2], [2, 2, -1, 1],
	[3, 0, 0, 3],
	[5, 1, 9, 2],
	[6, 0, 7, 2], [6, 2, 5, 1],
	[7, 0, 4, 3],
	[8, 1, -1, 2],
	[9, 0, 0, 1], [9, 1, 5, 2],
	[10, 0, 9, 3],
	[11, 0, 7, 2], [11, 2, 4, 1],
	[12, 0, 2, 3],
	[13, 1, 5, 1], [13, 2, 4, 1],
	[14, 0, 2, 1], [14, 1, -1, 2],
	[15, 1, 4, 2],
	[16, 0, 2, 2],
];

/**
 * A's return: its first half an octave down, the motif whole and then only
 * each bar's first note, held. The second half is A as written.
 */
const A_RETURN: readonly TuneNote[] = A_TUNE.flatMap((n): TuneNote[] => {
	const [bar, beat, note, dur] = n;
	if (bar > 8) return [n];
	if (bar <= 2) return [[bar, beat, note - 12, dur]];
	return beat === 0 ? [[bar, 0, note - 12, BEATS_PER_BAR]] : [];
});

/** The tune each section plays, for the listening pack's note-level comparison. */
export const TUNES: Record<SectionId, readonly TuneNote[]> = { A: A_TUNE, B: B_TUNE, "A'": A_RETURN };

/** Beat of a bar counted from 1 across the whole form. */
const at = (bar: number, beat: number) => (bar - 1) * BEATS_PER_BAR + beat;

/** Build a stem by running each section's bars through `build(chord, bar in the form from 1, bar in the section from 0, section)`. */
const perBar = (build: (chord: Chord, bar: number, i: number, section: SectionId) => NoteEvent[]): NoteEvent[] =>
	SECTIONS.flatMap((id, s) => SECTION_CHORDS[id].flatMap((chord, i) => build(chord, s * SECTION_BARS + i + 1, i, id)));

/**
 * The tune on a nylon-string guitar, an octave under the chime where a
 * guitar sings. Each bar's first note is played a little harder.
 */
const melody: NoteEvent[] = SECTIONS.flatMap((id, s) =>
	TUNES[id].map(([bar, beat, note, dur], k, tune) => ({
		beat: at(s * SECTION_BARS + bar, beat),
		note: note - 12,
		dur,
		vel: tune[k - 1]?.[0] === bar ? 0.8 : 1,
	})),
);

/**
 * A bed of guitar swells under the bar's chord: the root and the fifth above,
 * faded in with the volume so the pluck is hidden and only the ring is left.
 */
const pad: NoteEvent[] = perBar((chord, n) => [
	{ beat: at(n, 0), note: chord[0]!, dur: BEATS_PER_BAR, vel: 0.8 },
	{ beat: at(n, 0), note: chord[2]! + 12, dur: BEATS_PER_BAR, vel: 0.6 },
]);

/**
 * The village's fingerpicking. In A: the thumb on the root, a two-note pinch
 * on two, and every other bar one more note on three. In B it thins to the
 * thumb and the fifth on three, an open fifth with no third, and answers the
 * tune's gap at the end of each phrase. In the first half of A' the pinch
 * moves up an octave, over the tune instead of under it.
 */
const waltz: NoteEvent[] = perBar((chord, n, i, section) => {
	const thumb: NoteEvent = { beat: at(n, 0), note: chord[0]! - 12, dur: 3, vel: 0.9 };
	if (section === 'B') {
		if (i % 4 !== 3) return [thumb, { beat: at(n, 2), note: chord[2]! - 12, dur: 1, vel: 0.45 }];
		return [thumb, { beat: at(n, 1), note: chord[2]! - 12, dur: 2, vel: 0.45 }, { beat: at(n, 2), note: chord[0]!, dur: 1, vel: 0.4 }];
	}
	const up = section === "A'" && i < 8 ? 12 : 0;
	return [
		thumb,
		{ beat: at(n, 1), note: chord[1]! - 12 + up, dur: 2, vel: 0.5 },
		{ beat: at(n, 1), note: chord[2]! - 12 + up, dur: 2, vel: 0.45 },
		...(i % 2 === 1 && !up ? [{ beat: at(n, 2), note: chord[1]!, dur: 1, vel: 0.4 }] : []),
	];
});

/**
 * Forest exploration: a slow arpeggio on a twelve-string, one note a beat,
 * left to ring into the delay; every other bar leans on the off-beat. A
 * high mbira tine answers every fourth bar.
 */
const explore: NoteEvent[] = perBar((chord, n, i) => {
	const notes: NoteEvent[] =
		i % 2 === 0
			? [
					{ beat: at(n, 0), note: chord[0]! - 12, dur: 3, vel: 0.8 },
					{ beat: at(n, 1), note: chord[2]!, dur: 2, vel: 0.55 },
					{ beat: at(n, 2), note: chord[1]! + 12, dur: 1, vel: 0.5 },
				]
			: [
					{ beat: at(n, 0), note: chord[0]!, dur: 1.5, vel: 0.7 },
					{ beat: at(n, 1.5), note: chord[2]! + 12, dur: 1.5, vel: 0.5 },
				];
	if (i % 4 === 3) notes.push({ beat: at(n, 1), note: chord[1]! + 24, dur: 2, vel: 0.5, inst: 'mbira' });
	return notes;
});

/**
 * The river (#283): the thumb low on the root, then a ripple falling down
 * the chord on the twelve-string, like water running over stones. Every
 * other bar one more note trails after it. Notes from C4 down are the nylon's.
 */
const river: NoteEvent[] = perBar((chord, n, i) => [
	{ beat: at(n, 0), note: chord[0]! - 12, dur: 3, vel: 0.8 },
	{ beat: at(n, 1), note: chord[2]! + 12, dur: 1, vel: 0.5 },
	{ beat: at(n, 1.5), note: chord[1]! + 12, dur: 1, vel: 0.42 },
	{ beat: at(n, 2), note: chord[0]! + 12, dur: 1.5, vel: 0.38 },
	...(i % 2 === 1 ? [{ beat: at(n, 2.5), note: chord[2]!, dur: 1.5, vel: 0.32 }] : []),
]);

/** Shaker on the off-beats only: the even eighths made the fight sound machine-made. */
const shaker = (bar: number, vel = 1): NoteEvent[] =>
	[0.5, 1.5, 2.5].map((b) => ({ beat: at(bar, b), note: 0, dur: 0.25, vel: 0.75 * vel, drum: 'shaker' as const }));
const hit = (bar: number, b: number, kind: 'kick' | 'tom', vel: number): NoteEvent => ({ beat: at(bar, b), note: 0, dur: 0.5, vel, drum: kind });
/** Bass bars on each beat. Notes this low play on the bass; higher ones on the marimba (index.ts). */
const pulse = (bar: number, root: number): NoteEvent[] => [0, 1, 2].map((b) => ({ beat: at(bar, b), note: root - 24, dur: 0.8, vel: b === 0 ? 1 : 0.7 }));
const bar = (bar: number, b: number, note: number, vel: number, dur = 0.5): NoteEvent => ({ beat: at(bar, b), note, dur, vel });

/**
 * The fight's bar patterns (#256), so it isn't one loop: the plain groove, an
 * answering one with a second kick and a marimba stab on the off-beat, and a
 * busier one with toms on two and three. The fourth bar of every phrase is a fill.
 */
const GROOVES: ((n: number, chord: readonly number[]) => NoteEvent[])[] = [
	(n) => [hit(n, 0, 'kick', 1), hit(n, 1.5, 'tom', 0.7), ...shaker(n)],
	(n, c) => [hit(n, 0, 'kick', 1), hit(n, 2, 'kick', 0.55), hit(n, 1.5, 'tom', 0.6), bar(n, 1.5, c[2]!, 0.55), bar(n, 2.5, c[1]!, 0.45), ...shaker(n, 0.8)],
	(n) => [hit(n, 0, 'kick', 1), hit(n, 1, 'tom', 0.55), hit(n, 2, 'tom', 0.7), hit(n, 2.5, 'tom', 0.5), ...shaker(n)],
];

/**
 * Fills on the last bar of each four-bar phrase. A short one rolls the toms
 * down over beats two and three; the phrase-ending one at bars 8 and 16 runs
 * up the chord on the marimba against the toms, into the next downbeat.
 */
function fill(n: number, c: readonly number[], big: boolean): NoteEvent[] {
	if (!big) return [hit(n, 0, 'kick', 1), ...[1, 1.5, 2, 2.5].map((b, k) => hit(n, b, 'tom', 0.5 + k * 0.12)), ...shaker(n, 0.6)];
	const run = [c[0]!, c[1]!, c[2]!, c[0]! + 12, c[1]! + 12];
	return [
		hit(n, 0, 'kick', 1),
		...run.map((note, k) => bar(n, 0.5 + k * 0.5, note, 0.5 + k * 0.1)),
		hit(n, 2, 'tom', 0.75),
		hit(n, 2.5, 'tom', 0.9),
		hit(n, 2.5, 'kick', 0.6),
	];
}

/** The fight: frame drum, toms, shaker and bass bars, varied bar to bar with a fill every four bars. */
const combat: NoteEvent[] = perBar((chord, n, i) => {
	const drums = n % 4 === 0 ? fill(n, chord, n % 8 === 0) : GROOVES[i % 4 === 2 ? (i < 8 ? 0 : 2) : i % 4]!(n, chord);
	// The pulse rests under the big fill so the run speaks.
	return n % 8 === 0 ? [...drums, ...pulse(n, chord[0]!).slice(0, 1)] : [...drums, ...pulse(n, chord[0]!)];
});

/** The chord tone nearest `from`, going down (`dir` -1) or up (1), at any octave. */
function chordTone(chord: Chord, from: number, dir: 1 | -1): number {
	for (let note = from; ; note += dir) if (chord.some((c) => (note - c) % 12 === 0)) return note;
}

/**
 * A second guitar, for rooms further out (#257): one note a bar, a chord
 * tone a third or more from the tune's first note in that bar and held to
 * the bar's end. It sits under A and over B, where the tune is low. A' gets
 * A's line, so it ends up over the low first half. Bars the tune rests, it
 * rests.
 */
const harmony: NoteEvent[] = perBar((chord, n, i, section) => {
	const tune = section === 'B' ? B_TUNE : A_TUNE;
	const first = tune.find(([bar]) => bar === i + 1);
	if (!first) return [];
	const dir = section === 'B' ? 1 : -1;
	return [{ beat: at(n, first[1]), note: chordTone(chord, first[2] - 12 + 3 * dir, dir), dur: BEATS_PER_BAR - first[1], vel: 0.7 }];
});

/**
 * A twelve-string high over everything, for the furthest rooms (#257): in
 * the second bar of each four-bar phrase, the chord's fifth and then its
 * root above, off the beat and left to ring.
 */
const descant: NoteEvent[] = perBar((chord, n, i) =>
	i % 4 === 1
		? [
				{ beat: at(n, 0.5), note: chord[2]! + 12, dur: 2.5, vel: 0.5 },
				{ beat: at(n, 1.5), note: chord[0]! + 24, dur: 1.5, vel: 0.55 },
			]
		: [],
);

/** The note the low-health pedal holds: sol, the motif's first note, whatever the chord. */
const PEDAL = 7;

/**
 * Low health (#257): a heartbeat on a muted low string, two strokes at the
 * top of each bar an octave over the fight's bass, and every other bar a
 * high sol on the twelve-string that hangs over the changing chords
 * without resolving.
 */
const wounded: NoteEvent[] = perBar((chord, n, i) => [
	{ beat: at(n, 0), note: chord[0]! - 12, dur: 0.5, vel: 0.9 },
	{ beat: at(n, 0.5), note: chord[0]! - 12, dur: 0.5, vel: 0.6 },
	...(i % 2 === 0 ? [{ beat: at(n, 1.5), note: PEDAL, dur: 3, vel: 0.45 }] : []),
]);

/**
 * The lift when a fight starts (#256): an accent, then toms climbing in
 * eighths with the marimba running up the chord, into the downbeat at `to`
 * where the groove takes over. Beats are absolute, from the music's clock.
 */
export function liftNotes(from: number, to: number, chord: readonly number[]): { beat: number; note: NoteEvent }[] {
	const out: { beat: number; note: NoteEvent }[] = [
		{ beat: from, note: { beat: 0, note: 0, dur: 0.5, vel: 1, drum: 'kick' } },
		{ beat: from, note: { beat: 0, note: chord[0]! - 24, dur: 1, vel: 1 } },
		{ beat: from, note: { beat: 0, note: chord[0]!, dur: 1, vel: 1 } },
		{ beat: from, note: { beat: 0, note: chord[2]!, dur: 1, vel: 0.8 } },
	];
	const shape = [chord[0]!, chord[1]!, chord[2]!];
	const steps = Math.round((to - from) * 2);
	for (let k = 1; k < steps; k++) {
		const rise = k / steps;
		out.push({ beat: from + k / 2, note: { beat: 0, note: 0, dur: 0.5, vel: 0.4 + 0.5 * rise, drum: 'tom' } });
		out.push({ beat: from + k / 2, note: { beat: 0, note: shape[k % 3]! + 12 * Math.floor(k / 3), dur: 0.5, vel: 0.45 + 0.45 * rise } });
	}
	out.push({ beat: to, note: { beat: 0, note: chord[0]! + 12, dur: 1, vel: 1 } });
	return out;
}

/**
 * The fight resolving into the `room-clear` cue (#227), which starts `CLEAR_AFTER_CRUNCH` (0.5 s) after the
 * last enemy dies: a soft tom roll swelling over that half second, so the drums hand over to the cue's toms
 * instead of just fading. Times are seconds after the death.
 */
export const RESOLVE: readonly { at: number; note: NoteEvent }[] = [0.12, 0.22, 0.31, 0.39].map((at, k) => ({
	at,
	note: { beat: 0, note: 0, dur: 0.25, vel: 0.35 + k * 0.15, drum: 'tom' as const },
}));

export const SCORE: Record<StemId, readonly NoteEvent[]> = { pad, melody, waltz, explore, river, combat, harmony, descant, wounded };

/** The section a bar belongs to (bars count from 0 and wrap with the loop). */
export const sectionAt = (bar: number): SectionId => SECTIONS[Math.floor((((bar % BARS) + BARS) % BARS) / SECTION_BARS)]!;

export const secondsPerBeat = (bpm = BPM) => 60 / bpm;

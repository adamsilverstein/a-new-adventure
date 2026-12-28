import type { Expression, SampledInst } from './sampled';

/**
 * The village theme as note data. One 16-bar loop in 3/4, a slow lullaby
 * waltz, written in C and transposed to the generation's key at play time
 * (the same key as the heirloom chime, so the chime sits inside the music).
 * Notes are semitones from C5. Since #262 it's fingerpicked on guitars, with
 * fewer and slower notes than the marimba waltz before it, so it has room
 * to ring.
 */

export const BPM = 72;
export const BEATS_PER_BAR = 3;
export const BARS = 16;
export const LOOP_BEATS = BARS * BEATS_PER_BAR;

/** The stems, all on one clock. Game state only moves their gains. */
export type StemId = 'pad' | 'melody' | 'waltz' | 'explore' | 'river' | 'combat' | 'riverBed' | 'riverGuest' | 'guardianBed' | 'stagGuest' | 'trollGuest';
export const STEMS: readonly StemId[] = ['pad', 'melody', 'waltz', 'explore', 'river', 'combat', 'riverBed', 'riverGuest', 'guardianBed', 'stagGuest', 'trollGuest'];

/** A note in the loop. `beat` counts from the loop's start; `dur` is in beats. */
export interface NoteEvent {
	beat: number;
	note: number;
	dur: number;
	vel: number;
	/** Percussion voice, for the combat stem. */
	drum?: 'kick' | 'tom' | 'shaker';
	/** A struck instrument supporting the guitars, instead of the stem's own; or a recorded one (#474). */
	inst?: 'mbira' | 'marimba' | SampledInst;
	/** How a recorded clarinet or violin shapes the note (sampled.ts). */
	expr?: Expression;
	/** Seconds behind the grid, as a player leans: a recorded guitar's figure breathing before the chord changes. */
	lag?: number;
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

/**
 * The tune on a nylon-string guitar, an octave under the chime where a
 * guitar sings. On odd loops the first half rests, so over 15 minutes it
 * isn't always singing.
 */
const melody: NoteEvent[] = TUNE.map(([bar, beat, note, dur]) => ({
	beat: at(bar, beat),
	note: note - 12,
	dur,
	vel: beat === 0 ? 1 : 0.8,
	...(bar <= 8 ? { loops: 0 as const } : {}),
}));

/**
 * A bed of guitar swells under the bar's chord: the root and the fifth above,
 * faded in with the volume so the pluck is hidden and only the ring is left.
 */
const pad: NoteEvent[] = CHORDS.flatMap((chord, i) => [
	{ beat: at(i + 1, 0), note: chord[0]!, dur: BEATS_PER_BAR, vel: 0.8 },
	{ beat: at(i + 1, 0), note: chord[2]! + 12, dur: BEATS_PER_BAR, vel: 0.6 },
]);

/**
 * The village's fingerpicking: the thumb on the root, a two-note pinch on
 * two, and every other bar one more note on three. Three or four notes a
 * bar, where the marimba played five.
 */
const waltz: NoteEvent[] = CHORDS.flatMap((chord, i) => [
	{ beat: at(i + 1, 0), note: chord[0]! - 12, dur: 3, vel: 0.9 },
	{ beat: at(i + 1, 1), note: chord[1]! - 12, dur: 2, vel: 0.5 },
	{ beat: at(i + 1, 1), note: chord[2]! - 12, dur: 2, vel: 0.45 },
	...(i % 2 === 1 ? [{ beat: at(i + 1, 2), note: chord[1]!, dur: 1, vel: 0.4 }] : []),
]);

/**
 * Forest exploration: a slow arpeggio on a twelve-string, one note a beat,
 * left to ring into the delay; every other bar leans on the off-beat. A
 * high mbira tine answers every fourth bar.
 */
const explore: NoteEvent[] = CHORDS.flatMap((chord, i) => {
	const notes: NoteEvent[] =
		i % 2 === 0
			? [
					{ beat: at(i + 1, 0), note: chord[0]! - 12, dur: 3, vel: 0.8 },
					{ beat: at(i + 1, 1), note: chord[2]!, dur: 2, vel: 0.55 },
					{ beat: at(i + 1, 2), note: chord[1]! + 12, dur: 1, vel: 0.5 },
				]
			: [
					{ beat: at(i + 1, 0), note: chord[0]!, dur: 1.5, vel: 0.7 },
					{ beat: at(i + 1, 1.5), note: chord[2]! + 12, dur: 1.5, vel: 0.5 },
				];
	if (i % 4 === 3) notes.push({ beat: at(i + 1, 1), note: chord[1]! + 24, dur: 2, vel: 0.5, inst: 'mbira' });
	return notes;
});

/**
 * The river (#283): the thumb low on the root, then a ripple falling down
 * the chord on the twelve-string, like water running over stones. Every
 * other bar one more note trails after it. Notes from C4 down are the nylon's.
 */
const river: NoteEvent[] = CHORDS.flatMap((chord, i) => [
	{ beat: at(i + 1, 0), note: chord[0]! - 12, dur: 3, vel: 0.8 },
	{ beat: at(i + 1, 1), note: chord[2]! + 12, dur: 1, vel: 0.5 },
	{ beat: at(i + 1, 1.5), note: chord[1]! + 12, dur: 1, vel: 0.42 },
	{ beat: at(i + 1, 2), note: chord[0]! + 12, dur: 1.5, vel: 0.38 },
	...(i % 2 === 1 ? [{ beat: at(i + 1, 2.5), note: chord[2]!, dur: 1.5, vel: 0.32 }] : []),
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
const combat: NoteEvent[] = CHORDS.flatMap((chord, i) => {
	const n = i + 1;
	const drums = n % 4 === 0 ? fill(n, chord, n % 8 === 0) : GROOVES[i % 4 === 2 ? (i < 8 ? 0 : 2) : i % 4]!(n, chord);
	// The pulse rests under the big fill so the run speaks.
	return n % 8 === 0 ? [...drums, ...pulse(n, chord[0]!).slice(0, 1)] : [...drums, ...pulse(n, chord[0]!)];
});

/**
 * The lift when a fight starts (#256): an accent, then toms climbing in
 * eighths with the marimba running up the chord, into the downbeat at `to`
 * where the groove takes over. Beats are absolute, from the music's clock.
 * With `inst` a recorded instrument plays the chord instead, as written, with no muted bass (#474).
 */
export function liftNotes(from: number, to: number, chord: readonly number[], inst?: SampledInst): { beat: number; note: NoteEvent }[] {
	const by = inst ? { inst } : {};
	const out: { beat: number; note: NoteEvent }[] = [
		{ beat: from, note: { beat: 0, note: 0, dur: 0.5, vel: 1, drum: 'kick' } },
		{ beat: from, note: { beat: 0, note: chord[0]! + (inst ? 12 : -24), dur: 1, vel: 1, ...by } },
		{ beat: from, note: { beat: 0, note: chord[0]!, dur: 1, vel: 1, ...by } },
		{ beat: from, note: { beat: 0, note: chord[2]!, dur: 1, vel: 0.8, ...by } },
	];
	const shape = [chord[0]!, chord[1]!, chord[2]!];
	const steps = Math.round((to - from) * 2);
	for (let k = 1; k < steps; k++) {
		const rise = k / steps;
		out.push({ beat: from + k / 2, note: { beat: 0, note: 0, dur: 0.5, vel: 0.4 + 0.5 * rise, drum: 'tom' } });
		out.push({ beat: from + k / 2, note: { beat: 0, note: shape[k % 3]! + 12 * Math.floor(k / 3), dur: 0.5, vel: 0.45 + 0.45 * rise, ...by } });
	}
	out.push({ beat: to, note: { beat: 0, note: chord[0]! + 12, dur: 1, vel: 1, ...by } });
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

/**
 * The river on recorded instruments (#474, D49), the blend Adam picked in #434: a fingerpicked guitar in
 * a lilting triplet figure, three to a beat, in freygish on the key's tonic (in C: C, Db, E, F, G, Ab,
 * Bb), with the klezmer clarinet and violin as the guest. Two bars a chord: I, bII, vii, I, I, bII, iv, I.
 */
interface GuitarChord {
	bass: number;
	alt: number;
	/** The four strings above the bass, low to high. */
	up: readonly [number, number, number, number];
}
const FREY_I: GuitarChord = { bass: -24, alt: -29, up: [-17, -12, -8, -5] };
const FREY_II: GuitarChord = { bass: -23, alt: -28, up: [-16, -11, -7, -4] };
const FREY_IV: GuitarChord = { bass: -31, alt: -24, up: [-16, -12, -7, -4] }; // minor
const FREY_VII: GuitarChord = { bass: -26, alt: -31, up: [-19, -14, -11, -7] }; // minor
const FREYGISH: readonly GuitarChord[] = [FREY_I, FREY_II, FREY_VII, FREY_I, FREY_I, FREY_II, FREY_IV, FREY_I];
/** Two bars of the figure, a step per triplet eighth: 0 is the bass, then the four strings up. */
const FIGURE = [0, 1, 2, 3, 4, 3, 2, 1, 2, 5, 1, 2, 3, 4, 3, 2, 3, 4];

const riverBed: NoteEvent[] = FREYGISH.flatMap((c, i) =>
	FIGURE.map((step, k) => {
		const beat = i * 2 * BEATS_PER_BAR + k / 3;
		const bass = step === 0 || step === 5;
		// A player's phrasing over the two bars: louder towards the middle, a lean on each beat's first note,
		// and a little held back into the chord change.
		const arch = 0.82 + 0.3 * Math.sin((Math.PI * k) / FIGURE.length);
		return {
			beat,
			note: step === 0 ? c.bass : step === 5 ? c.alt : c.up[step - 1]!,
			dur: bass ? 3 : 1,
			vel: (bass ? 0.75 : k % 3 === 0 ? 0.45 : 0.32) * arch,
			inst: 'guitar' as const,
			lag: k >= FIGURE.length - 3 ? 0.012 * (k - FIGURE.length + 4) : k % 3 === 1 ? 0.008 : 0,
		};
	}),
);

/**
 * The guest, [bar, beat in bar, note, beats, instrument, expression]: the clarinet sings, the violin answers.
 * It plays on even loops only, with the guitar alone in between, so it stays a guest over a long river run.
 */
const GUEST: [number, number, number, number, 'clarinet' | 'violin', Expression?][] = [
	[3, 0, -5, 2, 'clarinet', { scoop: 0.5, vib: 0.2 }],
	[3, 2, -4, 2 / 3, 'clarinet'],
	[3, 8 / 3, -5, 4 / 3, 'clarinet', { vib: 0.15 }],
	[4, 1, -7, 1, 'clarinet'],
	[4, 2, -8, 1, 'clarinet'],
	[5, 0, -11, 2, 'clarinet', { sob: 1.3, vib: 0.15 }],
	[5, 2, -8, 0.5, 'clarinet'],
	[5, 2.5, -7, 0.5, 'clarinet'],
	[6, 0, -5, 8 / 3, 'clarinet', { vib: 0.2 }],
	[7, 0, -12, 2.8, 'clarinet', { scoop: 0.3, vib: 0.2 }],
	[9, 0, 0, 2, 'violin', { scoop: 1, vib: 0.2 }],
	[9, 2, 1, 1, 'violin', { vib: 0.1 }],
	[10, 0, 4, 2, 'violin', { scoop: 0.6, vib: 0.22 }],
	[10, 2, 5, 0.5, 'violin'],
	[10, 2.5, 4, 0.5, 'violin'],
	[11, 0, 1, 2.5, 'violin', { sob: 1, vib: 0.15 }],
	[12, 0, 0, 3, 'violin', { vib: 0.2 }],
	[13, 0, -4, 1.5, 'clarinet', { scoop: 0.5 }],
	[13, 1.5, -5, 0.5, 'clarinet'],
	[13, 2, -7, 1, 'clarinet'],
	[14, 0, -8, 1, 'clarinet'],
	[14, 1, -11, 2, 'clarinet', { sob: 1.5, vib: 0.15 }],
	[15, 0, -12, 3, 'clarinet', { vib: 0.2 }],
	[15, 0, 7, 3, 'violin', { vib: 0.12 }],
];
const riverGuest: NoteEvent[] = GUEST.map(([bar, beat, note, dur, inst, expr]) => ({
	beat: at(bar, beat),
	note,
	dur,
	loops: 0,
	// The violin's high note over the last phrase is a quiet answer.
	vel: inst === 'violin' ? (note >= 7 ? 0.35 : 0.7) : 0.75,
	inst,
	...(expr ? { expr } : {}),
}));

/**
 * A guardian's fight on the recorded instruments (#474, D49): the guitar drives in eighths in the same
 * mode as the river, a chord a bar, over the fight's own drums. The bass falls with the frame drum and the
 * alternate bass with the tom on the "and" of two. Bars 8 and 16 run down the scale into the next downbeat,
 * under the drums' big fill.
 */
const GUARDIAN: readonly GuitarChord[] = [
	FREY_I, FREY_I, FREY_II, FREY_I, FREY_IV, FREY_IV, FREY_II, FREY_I,
	FREY_IV, FREY_IV, FREY_I, FREY_I, FREY_II, FREY_II, FREY_VII, FREY_I,
];
const DRIVE = [
	[0, 2, 3, 5, 3, 4],
	[0, 3, 4, 5, 4, 2],
];
/** Down the scale to the tonic, an eighth a note (in C: Bb, Ab, G, F, E, Db). */
const GUARDIAN_RUN = [-14, -16, -17, -19, -20, -23];

const guardianBed: NoteEvent[] = GUARDIAN.flatMap((c, i) =>
	Array.from({ length: 6 }, (_, k) => {
		const run = i % 8 === 7;
		const step = DRIVE[i % 2]![k]!;
		const bass = step === 0 || step === 5;
		return {
			beat: at(i + 1, k / 2),
			note: run ? GUARDIAN_RUN[k]! : step === 0 ? c.bass : step === 5 ? c.alt : c.up[step - 1]!,
			dur: bass && !run ? 1.5 : 0.75,
			vel: run ? 0.6 + k * 0.05 : step === 0 ? 0.95 : bass ? 0.75 : 0.5,
			inst: 'guitar' as const,
		};
	}),
);

/** The chord under `bar` of the guardian's fight in the guitar's low register, for the lift: root, third, fifth. */
export function guardianChord(bar: number): readonly number[] {
	const c = GUARDIAN[bar % BARS]!;
	return c === FREY_IV ? [-19, -16, -12] : c === FREY_VII ? [-26, -23, -19] : [c.bass, c.bass + 4, c.bass + 7];
}

/** [bar, beat in bar, note, beats, expression]. */
type GuestNote = [number, number, number, number, Expression?];
const guest = (inst: 'clarinet' | 'violin', vel: number, notes: GuestNote[]): NoteEvent[] =>
	notes.map(([bar, beat, note, dur, expr]) => ({ beat: at(bar, beat), note, dur, vel, inst, ...(expr ? { expr } : {}) }));

/**
 * The guest in a guardian's fight plays four bars, then leaves the guitar and drums four, so it is heard
 * within ten seconds wherever in the loop the fight starts and still only half the time, as at the river.
 * The Old Stag has the violin: a high, proud call that falls away.
 */
const stagGuest = guest('violin', 0.75, [
	[1, 0, 7, 2.5, { scoop: 1, vib: 0.2 }],
	[1, 2.5, 8, 0.5],
	[2, 0, 7, 1],
	[2, 1, 5, 1],
	[2, 2, 4, 1],
	[3, 0, 5, 1.5, { scoop: 0.5, vib: 0.15 }],
	[3, 1.5, 4, 0.5],
	[3, 2, 1, 1],
	[4, 0, 0, 2.5, { sob: 1, vib: 0.2 }],
	[9, 0, 8, 2, { scoop: 1, vib: 0.2 }],
	[9, 2, 7, 1],
	[10, 0, 5, 2, { vib: 0.2 }],
	[10, 2, 4, 0.5],
	[10, 2.5, 5, 0.5],
	[11, 0, 7, 1.5, { scoop: 0.5 }],
	[11, 1.5, 5, 0.5],
	[11, 2, 4, 1],
	[12, 0, 4, 2.5, { sob: 1.3, vib: 0.2 }],
]);

/** The troll has the clarinet, low and lumbering, with short notes and heavy sobs. */
const trollGuest = guest('clarinet', 0.8, [
	[1, 0, -12, 0.5],
	[1, 0.5, -11, 0.5],
	[1, 1, -8, 1, { scoop: 0.5 }],
	[1, 2, -7, 0.5],
	[1, 2.5, -8, 0.5],
	[2, 0, -5, 1.5, { scoop: 1, vib: 0.15 }],
	[2, 1.5, -7, 0.5],
	[2, 2, -8, 1],
	[3, 0, -7, 1],
	[3, 1, -4, 1, { sob: 1 }],
	[3, 2, -7, 0.5],
	[3, 2.5, -8, 0.5],
	[4, 0, -11, 1],
	[4, 1, -12, 1.5, { sob: 1.5 }],
	[9, 0, -7, 1.5, { scoop: 1 }],
	[9, 1.5, -4, 0.5],
	[9, 2, -7, 1],
	[10, 0, 0, 1.5, { scoop: 1, vib: 0.2 }],
	[10, 1.5, -2, 0.5],
	[10, 2, -4, 1],
	[11, 0, -5, 1],
	[11, 1, -7, 0.5],
	[11, 1.5, -8, 0.5],
	[11, 2, -11, 1],
	[12, 0, -12, 2.5, { sob: 1.5, vib: 0.2 }],
]);

export const SCORE: Record<StemId, readonly NoteEvent[]> = { pad, melody, waltz, explore, river, combat, riverBed, riverGuest, guardianBed, stagGuest, trollGuest };

export const secondsPerBeat = (bpm = BPM) => 60 / bpm;

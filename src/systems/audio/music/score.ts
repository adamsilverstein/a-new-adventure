/**
 * The village theme as note data: a lullaby waltz in D major, 16 bars of 3/4
 * at 76 bpm (about 38 s a pass). Every stem is written against the same bars
 * and plays on one clock, so crossfading between them never drifts.
 *
 * The melody changes over a three-pass cycle (theme, theme an octave up,
 * then a sparse breath), so the loop takes almost two minutes to repeat
 * exactly and stays easy on the ear over a long run.
 */

export type LayerId = 'base' | 'village' | 'forest' | 'combat';
export type VoiceId = 'pad' | 'bass' | 'musicBox' | 'pluck' | 'harp' | 'flute' | 'drum' | 'shaker';

export interface ScoreEvent {
	layer: LayerId;
	voice: VoiceId;
	/** Beat within the pass, from 0. */
	beat: number;
	/** Length in beats. */
	dur: number;
	/** MIDI notes; one for most voices, a chord for the pad, none for percussion. */
	notes: number[];
	/** 0-1. */
	vel: number;
	/** Passes (mod PASS_CYCLE) this event plays on. Every pass when absent. */
	passes?: number[];
}

export const BPM = 76;
export const BEATS_PER_BAR = 3;
export const BARS = 16;
export const LOOP_BEATS = BARS * BEATS_PER_BAR;
/** Passes before the melody's variations come round again. */
export const PASS_CYCLE = 3;

type Chord = 'D' | 'Bm' | 'G' | 'A' | 'Em';

/** Pad voicing (around D3-E4) and bass root (G2-E3, high enough to carry on laptop speakers) for each chord. */
const VOICING: Record<Chord, { pad: number[]; bass: number }> = {
	D: { pad: [50, 57, 62, 66], bass: 50 },
	Bm: { pad: [47, 54, 59, 62], bass: 47 },
	G: { pad: [50, 55, 59, 62], bass: 43 },
	A: { pad: [49, 57, 61, 64], bass: 45 },
	Em: { pad: [52, 55, 59, 64], bass: 52 },
};

/** One chord per bar; a second chord takes the last beat. */
const BARS_CHORDS: [Chord, Chord?][] = [
	['D'], ['Bm'], ['G'], ['A'], ['D'], ['Bm'], ['Em', 'A'], ['D'],
	['G'], ['D'], ['G'], ['A'], ['Bm'], ['G'], ['Em', 'A'], ['D'],
];

/** The tune, as [midi, beats] per bar. Rising to the sixth and settling home, like a lullaby. */
const MELODY: [number, number][][] = [
	[[78, 2], [76, 1]],
	[[74, 2], [71, 1]],
	[[74, 1], [76, 1], [78, 1]],
	[[76, 3]],
	[[78, 2], [81, 1]],
	[[78, 2], [74, 1]],
	[[76, 1], [79, 1], [73, 1]],
	[[74, 3]],
	[[71, 1], [74, 1], [79, 1]],
	[[78, 2], [74, 1]],
	[[71, 1], [74, 1], [79, 1]],
	[[81, 2], [76, 1]],
	[[78, 1], [74, 1], [71, 1]],
	[[79, 2], [78, 1]],
	[[76, 1], [74, 1], [73, 1]],
	[[74, 3]],
];

/** The forest flute's slow line: one long note every two bars. */
const FLUTE: [number, number][] = [
	[78, 0], [76, 6], [78, 12], [74, 18], [71, 24], [74, 30], [76, 36], [74, 42],
];

/** Pad-voicing index for each eighth of a harp bar. */
const HARP_ROLL = [1, 2, 3, 1, 3, 2];

/** Chord sounding at `beat` within the pass. */
export function chordAt(beat: number): Chord {
	const bar = Math.floor(beat / BEATS_PER_BAR) % BARS;
	const [first, second] = BARS_CHORDS[bar]!;
	return second && beat % BEATS_PER_BAR >= 2 ? second : first;
}

/** Every event of one pass, sorted by beat. Pure, so tests and offline renders read the same score. */
export function buildScore(): ScoreEvent[] {
	const out: ScoreEvent[] = [];
	BARS_CHORDS.forEach(([first, second], bar) => {
		const b0 = bar * BEATS_PER_BAR;
		const chords: [Chord, number, number][] = second ? [[first, b0, 2], [second, b0 + 2, 1]] : [[first, b0, 3]];
		for (const [chord, beat, dur] of chords) {
			const v = VOICING[chord];
			// Base: a slow pad and a soft root, under every area.
			out.push({ layer: 'base', voice: 'pad', beat, dur, notes: v.pad, vel: 0.8 });
			out.push({ layer: 'base', voice: 'bass', beat, dur, notes: [v.bass], vel: beat === b0 ? 0.8 : 0.55 });
		}

		// Village: the music box tune, and a gentle waltz "pah-pah" on beats two and three.
		let at = b0;
		for (const [midi, len] of MELODY[bar]!) {
			out.push({ layer: 'village', voice: 'musicBox', beat: at, dur: len, notes: [midi], vel: 0.75, passes: [0] });
			out.push({ layer: 'village', voice: 'musicBox', beat: at, dur: len, notes: [midi + 12], vel: 0.55, passes: [1] });
			at += len;
		}
		// The breath pass keeps only the first note of each bar, low and soft.
		out.push({ layer: 'village', voice: 'musicBox', beat: b0, dur: 3, notes: [MELODY[bar]![0]![0] - 12], vel: 0.5, passes: [2] });
		for (const beat of [b0 + 1, b0 + 2]) {
			const pad = VOICING[chordAt(beat)].pad;
			for (const n of pad.slice(1)) out.push({ layer: 'village', voice: 'pluck', beat, dur: 1, notes: [n + 12], vel: 0.22 });
		}

		// Forest: a harp rolling up and down the chord in eighths.
		for (let i = 0; i < 6; i++) {
			const beat = b0 + i / 2;
			const pad = VOICING[chordAt(beat)].pad;
			// Up the chord, over the top an octave higher, and back down.
			const note = pad[HARP_ROLL[i]!]! + 12 + (i === 3 ? 12 : 0);
			out.push({ layer: 'forest', voice: 'harp', beat, dur: 0.5, notes: [note], vel: i === 0 ? 0.6 : 0.4 });
		}

		// Combat: a frame drum on one and three, soft shakers on the offbeats, and a low ostinato on the root.
		out.push({ layer: 'combat', voice: 'drum', beat: b0, dur: 1, notes: [], vel: 1 });
		out.push({ layer: 'combat', voice: 'drum', beat: b0 + 2, dur: 1, notes: [], vel: 0.6 });
		for (let i = 0; i < 6; i++) {
			const beat = b0 + i / 2;
			if (i % 2 === 1) out.push({ layer: 'combat', voice: 'shaker', beat, dur: 0.5, notes: [], vel: 0.5 });
			out.push({ layer: 'combat', voice: 'pluck', beat, dur: 0.5, notes: [VOICING[chordAt(beat)].bass], vel: i % 2 === 0 ? 0.6 : 0.35 });
		}
	});
	for (const [midi, beat] of FLUTE) out.push({ layer: 'forest', voice: 'flute', beat, dur: 5, notes: [midi], vel: 0.5 });
	return out.sort((a, b) => a.beat - b.beat);
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

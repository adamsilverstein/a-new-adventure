import type { BusId } from '../mixer';
import type { Synth } from '../synth';
import { CHIME_CUES } from './chime';
import { COMBAT_CUES } from './combat';
import { GUARDIAN_CUES } from './guardian';
import { IMPACT_CUES } from './impacts';
import { MOMENT_CUES } from './moments';
import { STEP_CUES } from './steps';
import { TROLL_CUES } from './troll';
import { UI_CUES } from './ui';
import { WORLD_CUES } from './world';

/** One entry in the catalogue. README.md lists every cue; keep the two in step. */
export interface CueDef {
	bus: BusId;
	/** Random pitch spread, as a fraction: 0.08 plays at 0.92-1.08x. */
	jitter: number;
	/** Seconds the cue may ring for, tail included. A unit test renders every cue against it. */
	maxLength: number;
	/** The same cue asked for again within this many seconds is dropped (one chime for a chest and its note). */
	minGap?: number;
	/** Extra share of the cue sent to the shared hall, over its bus's own send: musical moments ring out like the music. */
	wet?: number;
	/** Played on the guitars (`Synth.pluck`), so the engine renders its notes ahead for each new key. */
	strings?: boolean;
	/**
	 * `low` sits under every other sound (footsteps): it never cuts another
	 * voice, is the first cut when the pool is full, and plays quieter while
	 * any other cue sounds.
	 */
	priority?: 'low';
	/** Plays the music's recorded instruments once they have loaded (#474), so offline renders load them for it. */
	band?: boolean;
	/** Transposed to the current generation's key (the heirloom chime). */
	keyed?: boolean;
	/**
	 * Repeats within `window` seconds climb a semitone each, up to `steps`, so a
	 * spray of coins plays a rising run. Replaces `jitter`'s spread with a tiny one.
	 */
	ladder?: { window: number; steps: number; jitter: number };
	/** Schedule the sound at context time `t`. `pitch` multiplies frequencies, `gain` scales loudness. */
	play(s: Synth, t: number, pitch: number, gain: number): void;
	/**
	 * Other takes of the same sound, for cues heard hundreds of times a run.
	 * The engine rotates through `play` and these, never one twice in a row.
	 */
	variants?: readonly CueDef['play'][];
}

/**
 * The cue catalogue, one file per family of sounds. Names are the `fx:sound`
 * contract: rename one and every emitter must follow.
 */
export const CUES = {
	...IMPACT_CUES,
	...COMBAT_CUES,
	...GUARDIAN_CUES,
	...TROLL_CUES,
	...WORLD_CUES,
	...CHIME_CUES,
	...MOMENT_CUES,
	...STEP_CUES,
	...UI_CUES,
} satisfies Record<string, CueDef>;

export type CueId = keyof typeof CUES;

export function cueDef(id: string): CueDef | undefined {
	return Object.hasOwn(CUES, id) ? (CUES as Record<string, CueDef>)[id] : undefined;
}

/** Every take of a cue: `play`, then its `variants`. */
export function cueTakes(def: CueDef): readonly CueDef['play'][] {
	return def.variants ? [def.play, ...def.variants] : [def.play];
}

/**
 * The take to play next out of `count`: the first to start with, then any
 * but `last`, chosen evenly by `random` in [0, 1).
 */
export function nextTake(count: number, last: number | undefined, random: number): number {
	if (count < 2 || last === undefined) return 0;
	return (last + 1 + Math.min(count - 2, Math.floor(random * (count - 1)))) % count;
}

/**
 * Pitch ladder state per cue: each repeat within the window climbs a
 * semitone (up to `steps`), and a pause resets it.
 */
export class Ladder {
	private step = 0;
	private last = -Infinity;

	/** Pitch multiplier for a play at `now` seconds, with `jitter` in [-1, 1]. */
	next(def: NonNullable<CueDef['ladder']>, now: number, jitter = 0): number {
		this.step = now - this.last <= def.window ? Math.min(def.steps, this.step + 1) : 0;
		this.last = now;
		return Math.pow(2, this.step / 12) * (1 + jitter * def.jitter);
	}
}

import type { Mixer } from '../mixer';
import { C5, semis } from '../cues/notes';
import { makeNoise, Synth } from '../synth';
import { bass, drum, musicBox, pad, pluck } from './instruments';
import { CALM_VILLAGE, fadeTime, layerGains, type MusicState } from './mix';
import { BARS, BEATS_PER_BAR, LOOP_BEATS, STEMS, type StemId } from './score';
import { Sequencer, type ScheduledNote } from './sequencer';

export { CALM_VILLAGE, layerGains, type MusicState } from './mix';

/** Seconds after the context starts before the first downbeat. */
const LEAD_IN = 0.15;

/**
 * Fixed lift on the whole music mix (+6 dB). #219's renders put it about
 * 20 dB under the effect peaks at the default settings, nearly lost in play.
 */
export const MUSIC_TRIM = 2;

/** Music level under the pause menu: still there, out of the way. */
export const PAUSED_LEVEL = 0.3;

export interface MusicOptions {
	/** Semitones from C for the current generation's key (the chime's key). Read at each loop's start, and at the next bar after `rekey()`. */
	key?: () => number;
	/** Noise and scatter source in [0, 1). Defaults to Math.random; offline renders seed it. */
	noise?: () => number;
	/** Wall-clock milliseconds, for the debug hook's cost figure. */
	perfNow?: () => number;
}

/**
 * The music: one Sequencer clock driving five stems, each with its own gain
 * under the music bus. Game state only moves those gains (`setState`), so the
 * stems never drift: they read the same clock and a stem that fades back in
 * rejoins on the beat. Call `update()` every frame to schedule ahead.
 */
export class Music {
	readonly stems: Record<StemId, GainNode>;
	readonly seq: Sequencer;
	state: MusicState = CALM_VILLAGE;
	private targets: Record<StemId, number> = layerGains(CALM_VILLAGE);
	private readonly noise: AudioBuffer;
	/** Every stem goes through this on its way to the music bus, so pausing can pull the whole mix down. */
	private readonly out: GainNode;
	private readonly trim: GainNode;
	private key: number | null = null;
	private keyBar = -1;
	private rekeyPending = false;
	private paused = false;
	notes = 0;
	/** Average milliseconds of main-thread time per `update()`. */
	updateMs = 0;

	constructor(
		readonly ac: BaseAudioContext,
		mixer: Mixer,
		private readonly opts: MusicOptions = {},
	) {
		this.noise = makeNoise(ac, opts.noise);
		this.seq = new Sequencer(ac.currentTime + LEAD_IN);
		this.out = ac.createGain();
		this.trim = ac.createGain();
		this.trim.gain.value = MUSIC_TRIM;
		this.out.connect(this.trim).connect(mixer.bus('music'));
		const stems = {} as Record<StemId, GainNode>;
		for (const id of STEMS) {
			const g = ac.createGain();
			g.gain.value = this.targets[id];
			g.connect(this.out);
			stems[id] = g;
		}
		this.stems = stems;
	}

	/** Move every stem toward its level for `state`, starting at context time `at`. */
	setState(state: MusicState, at = this.ac.currentTime): void {
		const next = layerGains(state);
		for (const id of STEMS) {
			if (next[id] === this.targets[id]) continue;
			this.stems[id].gain.setTargetAtTime(next[id], at, fadeTime(id, next[id] > this.targets[id]));
		}
		this.state = state;
		this.targets = next;
	}

	/**
	 * A new heir may be in a new key: switch at the next bar instead of
	 * waiting up to a whole loop, so an early chest chime matches the music.
	 */
	rekey(): void {
		this.rekeyPending = true;
	}

	/** Pull the music down under the pause menu, or bring it back. It keeps time either way. */
	setPaused(paused: boolean): void {
		if (paused === this.paused) return;
		this.paused = paused;
		this.out.gain.setTargetAtTime(paused ? PAUSED_LEVEL : 1, this.ac.currentTime, paused ? 0.1 : 0.3);
	}

	/** Schedule the notes due in the next lookahead window. */
	update(now = this.ac.currentTime): void {
		const t0 = this.opts.perfNow?.();
		const due = this.seq.update(now, (id) => this.targets[id] > 0 || this.stems[id].gain.value > 0.002);
		for (const n of due) this.play(n);
		this.notes += due.length;
		if (t0 !== undefined) this.updateMs += ((this.opts.perfNow!() - t0) - this.updateMs) * 0.05;
	}

	targetGains(): Record<StemId, number> {
		return { ...this.targets };
	}

	snapshot() {
		const beat = Math.max(0, this.seq.beatAt(this.ac.currentTime));
		return {
			state: this.state,
			gains: this.targetGains(),
			/** Where each stem's gain is right now, mid-fade. */
			levels: Object.fromEntries(STEMS.map((id) => [id, Math.round(this.stems[id].gain.value * 1000) / 1000])),
			beat: Math.floor(beat),
			loop: Math.floor(beat / LOOP_BEATS),
			key: this.key ?? this.opts.key?.() ?? 0,
			paused: this.paused,
			notes: this.notes,
			skipped: this.seq.skipped,
			updateMs: Math.round(this.updateMs * 1000) / 1000,
		};
	}

	dispose(): void {
		for (const id of STEMS) this.stems[id].disconnect();
		this.out.disconnect();
		this.trim.disconnect();
	}

	/** The key for notes in `bar` (bars count from the start, not the loop). Notes arrive in time order. */
	private keyAt(bar: number): number {
		if (bar !== this.keyBar) {
			if (this.key === null || bar % BARS === 0 || this.rekeyPending) {
				this.key = this.opts.key?.() ?? 0;
				this.rekeyPending = false;
			}
			this.keyBar = bar;
		}
		return this.key!;
	}

	private play({ stem, time, note, beat }: ScheduledNote): void {
		const s = new Synth(this.ac, this.noise, this.stems[stem], this.opts.noise);
		const dur = note.dur * this.seq.spb;
		const hz = C5 * semis(note.note + this.keyAt(Math.floor(beat / BEATS_PER_BAR)));
		switch (stem) {
			case 'pad':
				return pad(s, time, hz, note.vel, dur);
			case 'melody':
				return musicBox(s, time, hz, note.vel, dur);
			case 'waltz':
				return pluck(s, time, hz, note.vel, dur);
			case 'explore':
				return note.note >= 12 ? musicBox(s, time, hz, note.vel * 0.7, dur) : pluck(s, time, hz, note.vel, dur);
			case 'combat':
				return note.drum ? drum(s, time, note.drum, note.vel) : bass(s, time, hz, note.vel, dur);
		}
	}
}

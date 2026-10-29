import type { Mixer } from '../mixer';
import { C5, semis } from '../cues/notes';
import { makeNoise, Synth } from '../synth';
import { bass, drum, musicBox, pad, pluck } from './instruments';
import { CALM_VILLAGE, fadeTime, layerGains, type MusicState } from './mix';
import { LOOP_BEATS, STEMS, type StemId } from './score';
import { Sequencer, type ScheduledNote } from './sequencer';

export { CALM_VILLAGE, layerGains, type MusicState } from './mix';

/** Seconds after the context starts before the first downbeat. */
const LEAD_IN = 0.15;

export interface MusicOptions {
	/** Semitones from C for the current generation's key (the chime's key). Read once per loop. */
	key?: () => number;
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
	private readonly keys = new Map<number, number>();
	notes = 0;
	/** Average milliseconds of main-thread time per `update()`. */
	updateMs = 0;

	constructor(
		readonly ac: BaseAudioContext,
		mixer: Mixer,
		private readonly opts: MusicOptions = {},
	) {
		this.noise = makeNoise(ac);
		this.seq = new Sequencer(ac.currentTime + LEAD_IN);
		const out = mixer.bus('music');
		const stems = {} as Record<StemId, GainNode>;
		for (const id of STEMS) {
			const g = ac.createGain();
			g.gain.value = this.targets[id];
			g.connect(out);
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
			key: this.keyFor(Math.floor(beat / LOOP_BEATS)),
			notes: this.notes,
			skipped: this.seq.skipped,
			updateMs: Math.round(this.updateMs * 1000) / 1000,
		};
	}

	dispose(): void {
		for (const id of STEMS) this.stems[id].disconnect();
	}

	private keyFor(loop: number): number {
		let key = this.keys.get(loop);
		if (key === undefined) {
			key = this.opts.key?.() ?? 0;
			this.keys.set(loop, key);
			this.keys.delete(loop - 2);
		}
		return key;
	}

	private play({ stem, time, note, loop }: ScheduledNote): void {
		const s = new Synth(this.ac, this.noise, this.stems[stem]);
		const dur = note.dur * this.seq.spb;
		const hz = C5 * semis(note.note + this.keyFor(loop));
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

import type { Mixer } from '../mixer';
import { C5, semis } from '../cues/notes';
import { makeNoise, Synth } from '../synth';
import { bass, bed, drum, marimba, mbira } from './instruments';
import { CALM_VILLAGE, fadeTime, layerGains, type MusicState } from './mix';
import { BARS, BEATS_PER_BAR, CHORDS, liftNotes, LOOP_BEATS, RESOLVE, STEMS, type StemId } from './score';
import { LOOKAHEAD, Sequencer, type ScheduledNote } from './sequencer';

export { CALM_VILLAGE, layerGains, type MusicState } from './mix';

/** Seconds after the context starts before the first downbeat. */
const LEAD_IN = 0.15;

/**
 * Fixed lift on the whole music mix (+6 dB). #219's renders put it about
 * 20 dB under the effect peaks at the default settings, nearly lost in play.
 */
export const MUSIC_TRIM = 2;

/** How much of the small wooden room the music plays in (#255). */
export const ROOM_WET = 0.24;

/** Where each player stands, left to right, so the band has some width. */
const STEM_PAN: Record<StemId, number> = { pad: 0, melody: 0.18, waltz: -0.22, explore: -0.12, combat: 0.06 };

/** Seconds from the last enemy's death to the `room-clear` cue (triggers.ts), where the drums hand over. */
export const CLEAR_HANDOVER = 0.5;

const fighting = (s: MusicState) => !s.mourning && (s.enemies > 0 || s.guardian);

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
	private readonly room: AudioNode[] = [];
	private readonly random: () => number;
	private key: number | null = null;
	private keyBar = -1;
	private rekeyPending = false;
	private paused = false;
	/** One-off notes outside the loop (the fight's lift and its resolve), in time order. */
	private extra: ScheduledNote[] = [];
	/** The fight's loop stays quiet before this beat (under the lift) and from `quietFrom` (after a clear). */
	private holdUntil = 0;
	private quietFrom = Infinity;
	notes = 0;
	/** Average milliseconds of main-thread time per `update()`. */
	updateMs = 0;

	constructor(
		readonly ac: BaseAudioContext,
		mixer: Mixer,
		private readonly opts: MusicOptions = {},
	) {
		this.random = opts.noise ?? Math.random;
		this.noise = makeNoise(ac, opts.noise);
		this.seq = new Sequencer(ac.currentTime + LEAD_IN);
		this.out = ac.createGain();
		this.trim = ac.createGain();
		this.trim.gain.value = MUSIC_TRIM;
		this.out.connect(this.trim).connect(mixer.bus('music'));
		this.buildRoom();
		const stems = {} as Record<StemId, GainNode>;
		for (const id of STEMS) {
			const g = ac.createGain();
			g.gain.value = this.targets[id];
			const pan = ac.createStereoPanner();
			pan.pan.value = STEM_PAN[id];
			g.connect(pan).connect(this.out);
			stems[id] = g;
		}
		this.stems = stems;
	}

	/**
	 * Move every stem toward its level for `state`, starting at context time
	 * `at`. A fight starting lifts in with an accent (#256); `cleared` (the
	 * last enemy down) rolls the drums into the `room-clear` cue instead of
	 * letting them fade.
	 */
	setState(state: MusicState, at = this.ac.currentTime, cleared = false): void {
		const next = layerGains(state);
		const lift = fighting(state) && !fighting(this.state);
		const resolve = cleared && !fighting(state) && fighting(this.state);
		if (lift) this.lift(at);
		if (resolve) this.resolve(at);
		for (const id of STEMS) {
			if (next[id] === this.targets[id]) continue;
			const rising = next[id] > this.targets[id];
			if (id === 'combat' && resolve) this.stems[id].gain.setTargetAtTime(next[id], at + CLEAR_HANDOVER, 0.25);
			// The accent has to land at full strength, so the drums come straight in.
			else if (id === 'combat' && lift) this.stems[id].gain.setTargetAtTime(next[id], at, 0.02);
			else this.stems[id].gain.setTargetAtTime(next[id], at, fadeTime(id, rising));
		}
		this.state = state;
		this.targets = next;
	}

	/** The accent on the next eighth, then a climb to the first downbeat a bar or more on, where the groove starts. */
	private lift(at: number): void {
		const from = Math.ceil(this.seq.beatAt(at + 0.05) * 2) / 2;
		const to = Math.ceil((from + BEATS_PER_BAR) / BEATS_PER_BAR) * BEATS_PER_BAR;
		const chord = CHORDS[Math.floor(from / BEATS_PER_BAR) % BARS]!;
		this.extra = liftNotes(from, to, chord).map(({ beat, note }) => ({ stem: 'combat' as const, time: this.seq.timeOf(beat), beat, note, loop: Math.floor(beat / LOOP_BEATS) }));
		this.holdUntil = to;
		this.quietFrom = Infinity;
	}

	/** Stop the loop where it's been handed out to, and roll the toms into the cue. */
	private resolve(at: number): void {
		this.quietFrom = this.seq.cursor;
		this.extra = RESOLVE.map(({ at: dt, note }) => {
			const beat = this.seq.beatAt(at + dt);
			return { stem: 'combat' as const, time: at + dt, beat, note, loop: Math.floor(beat / LOOP_BEATS) };
		});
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
		const due = this.seq
			.update(now, (id) => this.targets[id] > 0 || this.stems[id].gain.value > 0.002)
			.filter((n) => n.stem !== 'combat' || (n.beat >= this.holdUntil && n.beat < this.quietFrom));
		const horizon = now + LOOKAHEAD;
		if (this.extra.length && this.extra[0]!.time < horizon) {
			const k = this.extra.findIndex((n) => n.time >= horizon);
			due.push(...this.extra.splice(0, k < 0 ? this.extra.length : k));
			due.sort((a, b) => a.time - b.time);
		}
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
		for (const n of this.room) n.disconnect();
	}

	/**
	 * A small wooden room over the whole mix, so the bars and tines ring into
	 * a space instead of straight out of the speakers: a convolver over about
	 * 1.3 s of warm, decaying stereo noise, generated here, so nothing is downloaded.
	 */
	private buildRoom(): void {
		const ac = this.ac;
		if (typeof (ac as Partial<BaseAudioContext>).createConvolver !== 'function') return;
		const rate = ac.sampleRate;
		const len = Math.floor(rate * 1.3);
		const ir = ac.createBuffer(2, len, rate);
		for (let ch = 0; ch < 2; ch++) {
			const data = ir.getChannelData(ch);
			let lp = 0;
			for (let i = 0; i < len; i++) {
				const time = i / rate;
				// Darker as it decays, like air and wood soaking up the highs.
				const k = 0.55 + 0.4 * Math.exp(-time * 6);
				lp += k * ((this.random() * 2 - 1) - lp);
				// About -60 dB at 1.2 s, with a short gap before the first reflections.
				data[i] = time < 0.008 ? 0 : lp * Math.exp(-time * 5.8);
			}
		}
		const conv = ac.createConvolver();
		conv.buffer = ir;
		const wet = ac.createGain();
		wet.gain.value = ROOM_WET;
		this.out.connect(conv).connect(wet).connect(this.trim);
		this.room.push(conv, wet);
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
		// Players are never perfectly on the grid or even: a few milliseconds late and a little uneven in touch.
		const t = stem === 'pad' ? time : time + this.random() * 0.012;
		const vel = Math.min(1, note.vel * (0.9 + this.random() * 0.2));
		switch (stem) {
			case 'pad':
				return bed(s, t, hz, note.vel, dur);
			case 'melody':
				return mbira(s, t, hz, vel, dur, 0.13);
			case 'waltz':
				// The low root on one sits on the bass bars; the chord answers higher up.
				return marimba(s, t, hz, vel, note.note < -12 ? 0.13 : 0.075);
			case 'explore':
				return note.note >= 12 ? mbira(s, t, hz, vel * 0.7, dur, 0.08) : marimba(s, t, hz, vel, 0.085);
			case 'combat':
				// Low notes are the bass bars; the fills' runs and stabs sit higher on the marimba.
				if (note.drum) return drum(s, t, note.drum, vel);
				return note.note < -24 ? bass(s, t, hz, vel) : marimba(s, t, hz, vel, 0.09);
		}
	}
}

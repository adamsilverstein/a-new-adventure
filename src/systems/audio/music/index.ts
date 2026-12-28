import type { Mixer } from '../mixer';
import { C5, semis } from '../cues/notes';
import { stringBank, type VoiceId } from '../string-bank';
import { makeNoise, Synth } from '../synth';
import { RiverBed } from './ambience';
import { drum, marimba, mbira } from './instruments';
import { CALM_VILLAGE, fadeTime, layerGains, type MusicState } from './mix';
import { BARS, BEATS_PER_BAR, CHORDS, guardianChord, liftNotes, LOOP_BEATS, RESOLVE, SCORE, STEMS, type NoteEvent, type StemId } from './score';
import { playSampled, type SampledInst } from './sampled';
import { LOOKAHEAD, Sequencer, type ScheduledNote } from './sequencer';
import { sampleBank } from '../samples/bank';

export { CALM_VILLAGE, layerGains, type MusicState } from './mix';
export { riverLevel, RiverBed } from './ambience';

/** Seconds after the context starts before the first downbeat. */
const LEAD_IN = 0.15;

/**
 * Fixed lift on the whole music mix (+6 dB). #219's renders put it about
 * 20 dB under the effect peaks at the default settings, nearly lost in play.
 */
export const MUSIC_TRIM = 2;

/** The guitars' chorus and echo levels (#262), on top of the hall every bus shares (mixer.ts). */
export const CHORUS_WET = 0.3;
export const ECHO_WET = 0.2;
const ECHO_FEEDBACK = 0.34;

/** Stems played on the guitars, which go through the chorus and echo. The drums stay dry. */
const GUITAR_STEMS: readonly StemId[] = ['pad', 'melody', 'waltz', 'explore', 'river', 'riverBed', 'guardianBed'];

/** The guitar a note plays on, or null for a drum or a struck instrument. The fight's bass is the only muted string. */
export function noteVoice(stem: StemId, note: NoteEvent): VoiceId | null {
	if (note.drum || note.inst) return null;
	switch (stem) {
		case 'pad':
			return 'swell';
		case 'melody':
		case 'waltz':
			return 'nylon';
		case 'explore':
			return 'twelve';
		case 'river':
			return note.note <= -12 ? 'nylon' : 'twelve';
		case 'combat':
			return note.note < -24 ? 'muted' : null;
		case 'riverBed':
		case 'riverGuest':
		case 'guardianBed':
		case 'stagGuest':
		case 'trollGuest':
			return null;
	}
}

/** Every guitar note the score plays in `key`, by voice. */
export function scoreNotes(key: number): Map<VoiceId, Set<number>> {
	const notes = new Map<VoiceId, Set<number>>();
	for (const id of STEMS) {
		for (const n of SCORE[id]) {
			const voice = noteVoice(id, n);
			if (!voice) continue;
			if (!notes.has(voice)) notes.set(voice, new Set());
			notes.get(voice)!.add(C5 * semis(n.note + key));
		}
	}
	return notes;
}

/** Where each player stands, left to right, so the band has some width. */
const STEM_PAN: Record<StemId, number> = { pad: 0, melody: 0.18, waltz: -0.22, explore: -0.12, river: 0.12, combat: 0.06, riverBed: -0.1, riverGuest: 0.15, guardianBed: -0.1, stagGuest: 0.15, trollGuest: 0.15 };

const SAMPLED: readonly string[] = ['guitar', 'clarinet', 'violin'] satisfies SampledInst[];

/**
 * Level of the recorded instruments against the code-built stems (#474). At
 * 0.12 the blend's RMS is -28.7 dB against -28.5 for main's code-built river
 * (generation 1, default settings, `render-river.mjs`). The water bed under
 * both stays put, so the notes rise more than the mix: 0.06 read -31.8.
 */
export const RECORDED_GAIN = 0.12;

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
	/** False keeps the code-built stems and never fetches the recorded ones (#474): an offline "before" render. */
	recorded?: boolean;
}

/**
 * The music: one Sequencer clock driving the stems, each with its own gain
 * under the music bus. Game state only moves those gains (`setState`), so the
 * stems never drift: they read the same clock and a stem that fades back in
 * rejoins on the beat. Call `update()` every frame to schedule ahead.
 */
export class Music {
	readonly stems: Record<StemId, GainNode>;
	readonly seq: Sequencer;
	/** The river's ambience bed (#283). It follows the music's state but plays on the effects bus. */
	readonly river: RiverBed;
	state: MusicState = CALM_VILLAGE;
	private targets: Record<StemId, number> = layerGains(CALM_VILLAGE);
	private readonly noise: AudioBuffer;
	/** Every stem goes through this on its way to the music bus, so pausing can pull the whole mix down. */
	private readonly out: GainNode;
	private readonly trim: GainNode;
	/** The guitars' chorus and echo, in front of `out`. */
	private readonly guitars: GainNode;
	private readonly fx: AudioNode[] = [];
	private readonly fxSources: AudioScheduledSourceNode[] = [];
	private readonly random: () => number;
	private key: number | null = null;
	private keyBar = -1;
	private rekeyPending = false;
	private paused = false;
	/** The music's recorded instruments have loaded (#474): the river at peace and the guardians' fights play them. */
	recorded = false;
	private recordedAsked = false;
	/** One-off notes outside the loop (the fight's lift and its resolve), in time order. */
	private extra: ScheduledNote[] = [];
	/** The fight's loop stays quiet before this beat (under the lift) and from `quietFrom` (after a clear). */
	private holdUntil = 0;
	private quietFrom = Infinity;
	/** The last fight was a guardian's on the recorded guitar: the combat stem's own pitched notes, in another mode, stay out, through its fade too. */
	private drumsOnly = false;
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
		this.guitars = ac.createGain();
		this.guitars.connect(this.out);
		this.buildGuitarFx();
		const stems = {} as Record<StemId, GainNode>;
		for (const id of STEMS) {
			const g = ac.createGain();
			g.gain.value = this.targets[id];
			const pan = ac.createStereoPanner();
			pan.pan.value = STEM_PAN[id];
			g.connect(pan).connect(GUITAR_STEMS.includes(id) ? this.guitars : this.out);
			stems[id] = g;
		}
		this.stems = stems;
		this.river = new RiverBed(ac, mixer, { noise: opts.noise });
		this.recorded = opts.recorded !== false && sampleBank(ac).musicReady;
	}

	/**
	 * Fetch the recorded instruments the first time the music leaves the
	 * village (#474). Until they've all decoded, the code-built stems play.
	 */
	private askForRecorded(state: MusicState): void {
		if (this.recordedAsked || this.recorded || this.opts.recorded === false || state.area === 'village') return;
		this.recordedAsked = true;
		void sampleBank(this.ac).loadMusic();
	}

	/** Switch to the recorded instruments once the last has decoded, which may be on a retry after a room change. */
	private useRecordedWhenReady(): void {
		if (this.recorded || !this.recordedAsked || !sampleBank(this.ac).musicReady) return;
		this.recorded = true;
		this.setState(this.state);
	}

	/**
	 * Render every guitar note of the score in `key` ahead of time, off the
	 * main thread where the page can (StringBank.warm), so a note is ready
	 * when it's scheduled. Called at each loop's start: the bank skips notes
	 * it holds or is rendering, and keeps them from being evicted.
	 */
	warm(key: number): void {
		const bank = stringBank(this.ac);
		for (const [voice, hzs] of scoreNotes(key)) bank.warm(voice, hzs);
	}

	/**
	 * Move every stem toward its level for `state`, starting at context time
	 * `at`. A fight starting lifts in with an accent (#256); `cleared` (the
	 * last enemy down) rolls the drums into the `room-clear` cue instead of
	 * letting them fade.
	 */
	setState(state: MusicState, at = this.ac.currentTime, cleared = false): void {
		this.askForRecorded(state);
		const next = layerGains(state, this.recorded);
		const lift = fighting(state) && !fighting(this.state);
		const resolve = cleared && !fighting(state) && fighting(this.state);
		if (fighting(state)) this.drumsOnly = next.guardianBed > 0;
		// The guitar may take over during the code-built lift: the marimba left in its climb is in the other mode.
		if (this.drumsOnly) this.extra = this.extra.filter(({ note }) => note.drum !== undefined || note.inst === 'guitar');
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
		this.river.setState(state, at);
	}

	/** The accent on the next eighth, then a climb to the first downbeat a bar or more on, where the groove starts. */
	private lift(at: number): void {
		const from = Math.ceil(this.seq.beatAt(at + 0.05) * 2) / 2;
		const to = Math.ceil((from + BEATS_PER_BAR) / BEATS_PER_BAR) * BEATS_PER_BAR;
		const bar = Math.floor(from / BEATS_PER_BAR) % BARS;
		const notes = this.drumsOnly ? liftNotes(from, to, guardianChord(bar), 'guitar') : liftNotes(from, to, CHORDS[bar]!);
		this.extra = notes.map(({ beat, note }) => ({ stem: 'combat' as const, time: this.seq.timeOf(beat), beat, note, loop: Math.floor(beat / LOOP_BEATS) }));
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
		this.useRecordedWhenReady();
		this.river.update(now);
		const due = this.seq
			.update(now, (id) => this.targets[id] > 0 || this.stems[id].gain.value > 0.002)
			.filter((n) => n.stem !== 'combat' || (n.beat >= this.holdUntil && n.beat < this.quietFrom && (!this.drumsOnly || n.note.drum !== undefined)));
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
			/** The recorded instruments have loaded (#474). */
			recorded: this.recorded,
			river: this.river.snapshot(),
			notes: this.notes,
			skipped: this.seq.skipped,
			updateMs: Math.round(this.updateMs * 1000) / 1000,
		};
	}

	dispose(): void {
		this.river.dispose();
		for (const id of STEMS) this.stems[id].disconnect();
		this.out.disconnect();
		this.trim.disconnect();
		this.guitars.disconnect();
		for (const n of this.fx) n.disconnect();
		for (const src of this.fxSources) {
			try {
				src.stop();
			} catch {
				// Never started (a context that was already closed).
			}
		}
	}

	/**
	 * A little chorus and a soft echo on the guitars, the ethereal guitar
	 * sound: two short delays wobbling slowly, one each side, and a dotted
	 * eighth echo bouncing left and right, darker each time round.
	 */
	private buildGuitarFx(): void {
		const ac = this.ac;
		if (typeof (ac as Partial<BaseAudioContext>).createDelay !== 'function') return;
		const chorus = ac.createGain();
		chorus.gain.value = CHORUS_WET;
		chorus.connect(this.out);
		for (const [base, depth, rate, pan] of [
			[0.014, 0.0025, 0.23, -0.7],
			[0.019, 0.003, 0.31, 0.7],
		] as const) {
			const d = ac.createDelay(0.05);
			d.delayTime.value = base;
			const lfo = ac.createOscillator();
			lfo.frequency.value = rate;
			const amount = ac.createGain();
			amount.gain.value = depth;
			lfo.connect(amount).connect(d.delayTime);
			lfo.start(ac.currentTime);
			const p = ac.createStereoPanner();
			p.pan.value = pan;
			this.guitars.connect(d).connect(p).connect(chorus);
			this.fx.push(d, amount, p);
			this.fxSources.push(lfo);
		}
		const echo = ac.createGain();
		echo.gain.value = ECHO_WET;
		echo.connect(this.out);
		const time = this.seq.spb * 0.75;
		const left = ac.createDelay(2);
		const right = ac.createDelay(2);
		left.delayTime.value = time;
		right.delayTime.value = time;
		const tone = ac.createBiquadFilter();
		tone.type = 'lowpass';
		tone.frequency.value = 2600;
		const fb = ac.createGain();
		fb.gain.value = ECHO_FEEDBACK;
		const panL = ac.createStereoPanner();
		panL.pan.value = -0.8;
		const panR = ac.createStereoPanner();
		panR.pan.value = 0.8;
		this.guitars.connect(tone).connect(left);
		left.connect(panL).connect(echo);
		left.connect(right).connect(panR).connect(echo);
		right.connect(fb).connect(tone);
		this.fx.push(chorus, echo, left, right, tone, fb, panL, panR);
	}

	/** The key for notes in `bar` (bars count from the start, not the loop). Notes arrive in time order. */
	private keyAt(bar: number): number {
		if (bar !== this.keyBar) {
			if (this.key === null || bar % BARS === 0 || this.rekeyPending) {
				this.key = this.opts.key?.() ?? 0;
				this.warm(this.key);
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
		if (note.inst === 'mbira') return mbira(s, t, hz, vel * 0.7, dur, 0.06);
		if (note.inst === 'marimba') return marimba(s, t, hz, vel, 0.08);
		if (note.inst && SAMPLED.includes(note.inst)) {
			const midi = 72 + note.note + this.keyAt(Math.floor(beat / BEATS_PER_BAR));
			// A recorded guitar gets a looser hand than the modelled one: up to 25 ms late and a wider spread of touch.
			const guitar = note.inst === 'guitar';
			const when = t + (note.lag ?? 0) + (guitar ? this.random() * 0.013 : 0);
			const touch = guitar ? vel * (0.85 + this.random() * 0.3) : vel;
			playSampled(s, note.inst as SampledInst, when, midi, dur, Math.min(1, touch) * RECORDED_GAIN, note.expr);
			return;
		}
		// A fingerpicked note rings past its written length, until the hand moves on.
		const damp = dur + 1;
		switch (stem) {
			case 'pad':
				return s.pluck(t, 'swell', hz, 0.16 * note.vel, { vel: 0.6, swell: 1.1 });
			case 'melody':
				return s.pluck(t, 'nylon', hz, 0.13 * (0.5 + 0.5 * vel), { vel, damp });
			case 'waltz':
				// The thumb's root sits a little under the pinch.
				return s.pluck(t, 'nylon', hz, (note.note < -12 ? 0.09 : 0.06) * (0.5 + 0.5 * vel), { vel, damp });
			case 'explore':
				return s.pluck(t, 'twelve', hz, 0.13 * (0.5 + 0.5 * vel), { vel, damp: dur + 2 });
			case 'river':
				return s.pluck(t, noteVoice(stem, note)!, hz, (note.note <= -12 ? 0.1 : 0.12) * (0.5 + 0.5 * vel), { vel, damp: dur + 2 });
			case 'combat':
				// Low notes are the muted bass string; the fills' runs and stabs are on the marimba, in support.
				if (note.drum) return drum(s, t, note.drum, vel);
				return note.note < -24 ? s.pluck(t, 'muted', hz, 0.3 * (0.6 + 0.4 * vel), { vel }) : marimba(s, t, hz, vel, 0.09);
		}
	}
}

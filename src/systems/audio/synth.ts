import { sampleBank } from './samples/bank';
import { SAMPLES, type SampleRecipe } from './samples/sources';
import { stringBank, type VoiceId } from './string-bank';

/**
 * Building blocks for synthesised cues. One Synth is one voice; everything it
 * starts goes to `out`, and `end` tracks when the last of it stops, so the
 * voice pool knows its length. Cues may also build raw nodes on `ac`, as long
 * as they connect to `out` and hand their sources to `schedule`.
 */
export class Synth {
	end = 0;
	private readonly sources: AudioScheduledSourceNode[] = [];

	constructor(
		readonly ac: BaseAudioContext,
		private readonly noise: AudioBuffer,
		readonly out: AudioNode,
		/** Noise and scatter source in [0, 1). Seed it for reproducible offline renders. */
		readonly random: () => number = Math.random,
	) {}

	/** An oscillator sliding `from` to `to` Hz, with a 4 ms attack and an exponential decay over `dur`. */
	tone(t: number, type: OscillatorType, from: number, to: number, dur: number, gain: number): void {
		const osc = this.osc(type, t, from, to, dur);
		osc.connect(this.envelope(t, 0.004, dur, gain));
		this.schedule(osc, t, t + dur + 0.02);
	}

	/** Like `tone`, but fading in over `attack` and optionally through a chain of nodes: a swell, a growl, a rising buzz. */
	swell(t: number, type: OscillatorType, from: number, to: number, attack: number, dur: number, gain: number, through: AudioNode[] = []): OscillatorNode {
		const osc = this.osc(type, t, from, to, dur);
		let node: AudioNode = osc;
		for (const n of through) node = node.connect(n);
		node.connect(this.envelope(t, attack, dur, gain));
		this.schedule(osc, t, t + dur + 0.02);
		return osc;
	}

	/** Band-passed white noise sweeping `fromHz` to `toHz`. */
	noiseBurst(t: number, dur: number, fromHz: number, toHz: number, gain: number, q: number, attack = 0.004): void {
		const ac = this.ac;
		const src = ac.createBufferSource();
		src.buffer = this.noise;
		src.playbackRate.value = 0.8 + this.random() * 0.4;
		const filter = ac.createBiquadFilter();
		filter.type = 'bandpass';
		filter.Q.value = q;
		filter.frequency.setValueAtTime(fromHz, t);
		filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
		src.connect(filter).connect(this.envelope(t, attack, dur, gain));
		this.schedule(src, t, t + dur + 0.02, this.random() * 0.2);
	}

	/** `count` tiny noise clicks scattered over `spread` seconds: splinters, gravel, crackle. */
	ticks(t: number, count: number, spread: number, lowHz: number, highHz: number, gain: number): void {
		for (let i = 0; i < count; i++) {
			const at = t + this.random() * spread;
			const hz = lowHz + this.random() * (highHz - lowHz);
			this.noiseBurst(at, 0.012 + this.random() * 0.02, hz, hz * 0.7, gain * (0.5 + this.random() * 0.5), 4);
		}
	}

	/**
	 * A music-box tine: a sine with a slightly inharmonic overtone that dies
	 * fast, and a tiny pluck click. The family's sound (chime, chests, UI).
	 */
	tine(t: number, hz: number, gain: number, decay = 1.6): void {
		this.tone(t, 'sine', hz, hz, decay, gain);
		this.tone(t, 'sine', hz * 2.756, hz * 2.756, decay * 0.25, gain * 0.22);
		this.tone(t, 'sine', hz * 5.404, hz * 5.404, decay * 0.08, gain * 0.1);
		this.noiseBurst(t, 0.012, Math.min(9000, hz * 6), Math.min(9000, hz * 6), gain * 0.12, 2);
	}

	/**
	 * A plucked guitar note (#262), from the context's string bank. A softer
	 * `vel` sounds darker as well as quieter. `swell` fades it in over that
	 * many seconds (a volume-pedal swell, so the pluck is hidden); `damp`
	 * stops the string with the hand after that many seconds.
	 */
	pluck(t: number, voice: VoiceId, hz: number, gain: number, o: { vel?: number; swell?: number; damp?: number } = {}): void {
		const ac = this.ac;
		const vel = o.vel ?? 1;
		const buf = stringBank(ac).buffer(voice, hz);
		const src = ac.createBufferSource();
		src.buffer = buf;
		// A couple of cents either way: no two plucks are quite the same.
		src.playbackRate.value = 1 + (this.random() - 0.5) * 0.002;
		const tone = ac.createBiquadFilter();
		tone.type = 'lowpass';
		tone.frequency.value = Math.min(11000, hz * (3 + 13 * vel * vel));
		tone.Q.value = 0.5;
		const g = ac.createGain();
		const level = Math.max(0.0002, gain);
		if (o.swell) {
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(level, t + o.swell);
		} else g.gain.value = level;
		let stop = t + buf.duration;
		if (o.damp !== undefined && o.damp < buf.duration) {
			g.gain.setTargetAtTime(0, t + o.damp, 0.07);
			stop = Math.min(stop, t + o.damp + 0.5);
		}
		src.connect(tone).connect(g).connect(this.out);
		this.schedule(src, t, stop);
	}

	/** A gain whose level wobbles at `rate` Hz by `depth` (0-1), for `swell`'s chain: wing beats, a bellow's throb. */
	tremolo(t: number, stop: number, rate: number, depth: number): GainNode {
		const g = this.ac.createGain();
		g.gain.value = 1 - depth / 2;
		const lfo = this.ac.createOscillator();
		lfo.frequency.value = rate;
		const amount = this.ac.createGain();
		amount.gain.value = depth / 2;
		lfo.connect(amount).connect(g.gain);
		this.schedule(lfo, t, stop);
		return g;
	}

	/** A low-pass filter for `swell`'s chain. */
	lowpass(hz: number, q = 1): BiquadFilterNode {
		const f = this.ac.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = hz;
		f.Q.value = q;
		return f;
	}

	/**
	 * A recorded sample (#474) at `rate` times its speed, so pitch and length
	 * move together. False when the sample hasn't loaded on this context: the
	 * cue then plays its code-built sound instead.
	 */
	sample(t: number, id: string, gain: number, rate = 1): boolean {
		const buf = sampleBank(this.ac).get(id);
		if (!buf) return false;
		const src = this.ac.createBufferSource();
		src.buffer = buf;
		src.playbackRate.value = rate;
		const g = this.ac.createGain();
		g.gain.value = gain;
		src.connect(g).connect(this.out);
		this.schedule(src, t, t + buf.duration / rate + 0.01);
		return true;
	}

	/**
	 * MIDI note `midi` (fractional is fine) from the nearest sample in `ids`
	 * that knows its note, pitched by playback rate. False until all of them
	 * have loaded, so no note is ever stretched from a far strike: the cue
	 * plays its code-built sound instead.
	 */
	note(t: number, ids: readonly string[], midi: number, gain: number): boolean {
		const bank = sampleBank(this.ac);
		let best: string | null = null;
		let bestNote = 0;
		for (const id of ids) {
			const note = (SAMPLES as Record<string, SampleRecipe>)[id]?.note;
			if (note === undefined) continue;
			if (!bank.get(id)) return false;
			if (best === null || Math.abs(note - midi) < Math.abs(bestNote - midi)) {
				best = id;
				bestNote = note;
			}
		}
		return best !== null && this.sample(t, best, gain, Math.pow(2, (midi - bestNote) / 12));
	}

	/** Start and stop a source the cue built itself, so the voice limit can cut it. */
	schedule(src: AudioScheduledSourceNode, t: number, stop: number, offset?: number): void {
		if (offset === undefined) src.start(t);
		else (src as AudioBufferSourceNode).start(t, offset);
		src.stop(stop);
		this.sources.push(src);
		this.end = Math.max(this.end, stop);
	}

	/** Stop everything this voice started, now. */
	stopAll(at: number): void {
		for (const s of this.sources) {
			try {
				s.stop(at);
			} catch {
				// Already stopped.
			}
		}
	}

	private osc(type: OscillatorType, t: number, from: number, to: number, dur: number): OscillatorNode {
		const osc = this.ac.createOscillator();
		osc.type = type;
		osc.frequency.setValueAtTime(from, t);
		if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
		return osc;
	}

	private envelope(t: number, attack: number, dur: number, gain: number): GainNode {
		const g = this.ac.createGain();
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(attack, dur * 0.9));
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		g.connect(this.out);
		return g;
	}
}

/** Half a second of white noise, shared by every burst. */
export function makeNoise(ac: BaseAudioContext, random: () => number = Math.random): AudioBuffer {
	const len = Math.floor(ac.sampleRate * 0.5);
	const buf = ac.createBuffer(1, len, ac.sampleRate);
	const data = buf.getChannelData(0);
	for (let i = 0; i < len; i++) data[i] = random() * 2 - 1;
	return buf;
}

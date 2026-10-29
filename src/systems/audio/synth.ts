/**
 * Building blocks for synthesised cues: an enveloped oscillator and a filtered
 * noise burst. One Synth is one voice; everything it starts goes to `out`, and
 * `end` tracks when the last of it stops, so the voice pool knows its length.
 */
export class Synth {
	end = 0;
	private readonly sources: AudioScheduledSourceNode[] = [];

	constructor(
		readonly ac: BaseAudioContext,
		private readonly noise: AudioBuffer,
		readonly out: AudioNode,
	) {}

	tone(t: number, type: OscillatorType, from: number, to: number, dur: number, gain: number): void {
		const ac = this.ac;
		const osc = ac.createOscillator();
		osc.type = type;
		osc.frequency.setValueAtTime(from, t);
		if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
		osc.connect(envelope(ac, t, dur, gain)).connect(this.out);
		this.start(osc, t, t + dur + 0.02);
	}

	noiseBurst(t: number, dur: number, fromHz: number, toHz: number, gain: number, q: number): void {
		const ac = this.ac;
		const src = ac.createBufferSource();
		src.buffer = this.noise;
		src.playbackRate.value = 0.8 + Math.random() * 0.4;
		const filter = ac.createBiquadFilter();
		filter.type = 'bandpass';
		filter.Q.value = q;
		filter.frequency.setValueAtTime(fromHz, t);
		filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
		src.connect(filter).connect(envelope(ac, t, dur, gain)).connect(this.out);
		this.start(src, t, t + dur + 0.02, Math.random() * 0.2);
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

	private start(src: AudioScheduledSourceNode, t: number, stop: number, offset?: number): void {
		if (offset === undefined) src.start(t);
		else (src as AudioBufferSourceNode).start(t, offset);
		src.stop(stop);
		this.sources.push(src);
		this.end = Math.max(this.end, stop);
	}
}

/** Half a second of white noise, shared by every burst. */
export function makeNoise(ac: BaseAudioContext): AudioBuffer {
	const len = Math.floor(ac.sampleRate * 0.5);
	const buf = ac.createBuffer(1, len, ac.sampleRate);
	const data = buf.getChannelData(0);
	for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
	return buf;
}

function envelope(ac: BaseAudioContext, t: number, dur: number, gain: number): GainNode {
	const g = ac.createGain();
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
	g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	return g;
}

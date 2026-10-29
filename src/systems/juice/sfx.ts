import type { SoundId } from './recipes';

/**
 * Placeholder sound effects synthesised with WebAudio: no asset files. Every
 * sound is a few oscillators or a noise burst through a filter with a fast
 * envelope. Real audio replaces this later; the call sites stay the same.
 *
 * The AudioContext is created lazily and resumed on the first user gesture
 * (browser autoplay rules). Without WebAudio (tests, old browsers) `play` only
 * counts, so the rest of juice behaves the same.
 */
export class Sfx {
	/** Plays requested per sound, whether or not audio is available. Read by the debug hook. */
	readonly counts: Partial<Record<SoundId, number>> = {};
	private ac: AudioContext | null = null;
	private master: GainNode | null = null;
	private noise: AudioBuffer | null = null;
	private volume = 0.8;
	private readonly unlock = () => this.context()?.resume();

	constructor(private readonly target: EventTarget | null = typeof window === 'undefined' ? null : window) {
		this.target?.addEventListener('pointerdown', this.unlock);
		this.target?.addEventListener('keydown', this.unlock);
	}

	get state(): AudioContextState | 'unavailable' {
		return this.ac?.state ?? (audioContextCtor() ? 'suspended' : 'unavailable');
	}

	setVolume(volume: number): void {
		this.volume = Math.max(0, Math.min(1, volume));
		if (this.master && this.ac) this.master.gain.setTargetAtTime(this.volume, this.ac.currentTime, 0.02);
	}

	/** `pitch` is a playback-rate style multiplier, `gain` scales loudness. */
	play(id: SoundId, pitch = 1, gain = 1): void {
		this.counts[id] = (this.counts[id] ?? 0) + 1;
		const ac = this.context();
		if (!ac || !this.master || ac.state !== 'running' || this.volume <= 0) return;
		const t = ac.currentTime;
		switch (id) {
			case 'crunch':
				this.noiseBurst(t, 0.2, 2600 * pitch, 500 * pitch, 0.9 * gain, 2);
				this.tone(t, 'sine', 150 * pitch, 45, 0.14, 0.8 * gain);
				this.noiseBurst(t + 0.035, 0.06, 4200 * pitch, 2000, 0.35 * gain, 6);
				break;
			case 'boom':
				this.noiseBurst(t, 0.45, 1500 * pitch, 180, 1 * gain, 1.2);
				this.tone(t, 'sine', 90 * pitch, 30, 0.4, 1 * gain);
				break;
			case 'thud':
				this.tone(t, 'triangle', 240 * pitch, 70, 0.1, 0.7 * gain);
				this.noiseBurst(t, 0.05, 1800 * pitch, 800, 0.4 * gain, 3);
				break;
			case 'whoosh':
				this.noiseBurst(t, 0.16, 600 * pitch, 2400 * pitch, 0.25 * gain, 1.5);
				break;
			case 'hurt':
				this.tone(t, 'square', 330 * pitch, 110, 0.18, 0.35 * gain);
				this.noiseBurst(t, 0.1, 1200, 400, 0.4 * gain, 2);
				break;
			case 'jingle':
				// Two bright pings a fifth apart, the second a beat late: a coin, not a beep.
				this.tone(t, 'triangle', 1318.5 * pitch, 1318.5 * pitch, 0.22, 0.35 * gain);
				this.tone(t + 0.045, 'sine', 1975.5 * pitch, 1975.5 * pitch, 0.28, 0.25 * gain);
				break;
			case 'sparkle':
				for (let i = 0; i < 3; i++) this.tone(t + i * 0.03, 'sine', (2093 + i * 330) * pitch, 2093 * pitch, 0.12, 0.12 * gain);
				break;
		}
	}

	dispose(): void {
		this.target?.removeEventListener('pointerdown', this.unlock);
		this.target?.removeEventListener('keydown', this.unlock);
		void this.ac?.close();
		this.ac = null;
	}

	private context(): AudioContext | null {
		if (this.ac) return this.ac;
		const Ctor = audioContextCtor();
		if (!Ctor) return null;
		try {
			this.ac = new Ctor();
		} catch {
			return null;
		}
		this.master = this.ac.createGain();
		this.master.gain.value = this.volume;
		// A gentle limiter so stacked crunches don't clip.
		const comp = this.ac.createDynamicsCompressor();
		comp.threshold.value = -10;
		comp.ratio.value = 6;
		this.master.connect(comp).connect(this.ac.destination);
		const len = Math.floor(this.ac.sampleRate * 0.5);
		this.noise = this.ac.createBuffer(1, len, this.ac.sampleRate);
		const data = this.noise.getChannelData(0);
		for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
		return this.ac;
	}

	private tone(t: number, type: OscillatorType, from: number, to: number, dur: number, gain: number): void {
		const ac = this.ac!;
		const osc = ac.createOscillator();
		osc.type = type;
		osc.frequency.setValueAtTime(from, t);
		if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
		osc.connect(envelope(ac, t, dur, gain)).connect(this.master!);
		osc.start(t);
		osc.stop(t + dur + 0.02);
	}

	private noiseBurst(t: number, dur: number, fromHz: number, toHz: number, gain: number, q: number): void {
		const ac = this.ac!;
		const src = ac.createBufferSource();
		src.buffer = this.noise;
		src.playbackRate.value = 0.8 + Math.random() * 0.4;
		const filter = ac.createBiquadFilter();
		filter.type = 'bandpass';
		filter.Q.value = q;
		filter.frequency.setValueAtTime(fromHz, t);
		filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
		src.connect(filter).connect(envelope(ac, t, dur, gain)).connect(this.master!);
		src.start(t, Math.random() * 0.2);
		src.stop(t + dur + 0.02);
	}
}

function envelope(ac: AudioContext, t: number, dur: number, gain: number): GainNode {
	const g = ac.createGain();
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
	g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	return g;
}

function audioContextCtor(): typeof AudioContext | null {
	const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
	return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/**
 * Coin pitch: each pickup within `window` seconds of the last climbs a
 * semitone (up to an octave), so a spray of coins plays a rising run.
 */
export class JingleLadder {
	private step = 0;
	private last = -Infinity;

	constructor(
		private readonly windowSeconds = 0.6,
		private readonly maxSteps = 12,
	) {}

	/** Pitch multiplier for a pickup at time `now` (seconds), with `jitter` in [-1, 1] for a little variety. */
	next(now: number, jitter = 0): number {
		this.step = now - this.last <= this.windowSeconds ? Math.min(this.maxSteps, this.step + 1) : 0;
		this.last = now;
		return Math.pow(2, this.step / 12) * (1 + jitter * 0.015);
	}
}

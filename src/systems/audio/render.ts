import { DEFAULT_SETTINGS } from '@core/settings';
import { cueDef, CUES, cueTakes, type CueDef } from './cues';
import { AudioEngine } from './engine';
import { Mixer } from './mixer';
import { Music, type MusicState } from './music';
import { sampleBank } from './samples/bank';

/** One cue on a render timeline. */
export interface Hit {
	cue: string;
	at: number;
	pan?: number;
	gain?: number;
	/** Pitch multiplier, eg. a generation's chime key. */
	pitch?: number;
	/** Which take of a varied cue; the engine's rotation when left out. */
	take?: number;
}

/** Anything that plays cues at the context's current time: the engine, or M1's Sfx for a before/after. */
export type Player = (ac: OfflineAudioContext, hit: Hit) => void;

/**
 * Render a timeline of cues offline, for PR samples (#52 and later audio PRs).
 * Dev and tool use only: the game never imports this. `currentTime` is pinned
 * to each hit's time while it schedules, so players that read the clock (as
 * every cue does) land where the timeline says.
 */
export async function renderHits(hits: Hit[], seconds: number, player: Player = enginePlayer(), sampleRate = 44100, samples = true): Promise<AudioBuffer> {
	const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
	// The recorded samples (#474), as the game plays them once loaded. Without them, the code-built sounds.
	if (samples) await sampleBank(ac).load();
	if (samples && hits.some((h) => cueDef(h.cue)?.band)) await sampleBank(ac).loadMusic();
	let now = 0;
	Object.defineProperty(ac, 'currentTime', { get: () => now });
	Object.defineProperty(ac, 'state', { get: () => 'running' });
	for (const hit of [...hits].sort((a, b) => a.at - b.at)) {
		now = hit.at;
		player(ac, hit);
	}
	return ac.startRendering();
}

/** Plays hits through a fresh AudioEngine, centred pitch, at the default settings unless `volumes` says otherwise. */
export function enginePlayer(volumes = DEFAULT_SETTINGS, key = 0, hall = true): Player {
	let engine: AudioEngine | null = null;
	let clock = 0;
	return (ac, hit) => {
		engine ??= new AudioEngine(volumes, { target: null, offline: true, create: () => ac, clock: () => clock, random: () => 0.5, key: () => key, noise: seeded(7), hall });
		clock = hit.at;
		engine.play(hit.cue, { pan: hit.pan ?? 0, gain: hit.gain ?? 1, pitch: hit.pitch ?? 1, take: hit.take });
	};
}

/** 16-bit PCM WAV of a rendered buffer. `mono` folds it to one channel, for smaller PR samples. */
export function toWav(buf: AudioBuffer, mono = false): Uint8Array {
	const channels = mono ? 1 : buf.numberOfChannels;
	const frames = buf.length;
	const out = new DataView(new ArrayBuffer(44 + frames * channels * 2));
	const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
	str(0, 'RIFF');
	out.setUint32(4, 36 + frames * channels * 2, true);
	str(8, 'WAVE');
	str(12, 'fmt ');
	out.setUint32(16, 16, true);
	out.setUint16(20, 1, true);
	out.setUint16(22, channels, true);
	out.setUint32(24, buf.sampleRate, true);
	out.setUint32(28, buf.sampleRate * channels * 2, true);
	out.setUint16(32, channels * 2, true);
	out.setUint16(34, 16, true);
	str(36, 'data');
	out.setUint32(40, frames * channels * 2, true);
	const data = mono ? [mixdown(buf)] : Array.from({ length: channels }, (_, c) => buf.getChannelData(c));
	let o = 44;
	for (let i = 0; i < frames; i++) {
		for (let c = 0; c < channels; c++) {
			const v = Math.max(-1, Math.min(1, data[c]![i]!));
			out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
			o += 2;
		}
	}
	return new Uint8Array(out.buffer);
}

function mixdown(buf: AudioBuffer): Float32Array {
	const out = new Float32Array(buf.length);
	for (let c = 0; c < buf.numberOfChannels; c++) {
		const d = buf.getChannelData(c);
		for (let i = 0; i < d.length; i++) out[i]! += d[i]! / buf.numberOfChannels;
	}
	return out;
}

/** A seeded source in [0, 1) (mulberry32), so offline renders come out the same every time. */
export function seeded(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Seed Math.random, for code that reads it directly (M1's juice/sfx.ts in the before/after render). */
export function seedRandom(seed: number): () => void {
	const real = Math.random;
	Math.random = seeded(seed);
	return () => (Math.random = real);
}

export interface CueMeasure {
	/** The cue id; a varied cue's other takes follow it as `hit (take 2)`. */
	cue: string;
	bus: CueDef['bus'];
	/** Loudest sample, 1 is full scale. */
	peak: number;
	/** Seconds until the sound last rises above -60 dB. */
	length: number;
	maxLength: number;
}

/** Concatenate rendered buffers with `gap` seconds of silence between them. */
export function concat(bufs: AudioBuffer[], gap = 0): AudioBuffer {
	const rate = bufs[0]!.sampleRate;
	const gapFrames = Math.round(gap * rate);
	const length = bufs.reduce((n, b) => n + b.length + gapFrames, 0);
	const out = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
	let o = 0;
	for (const b of bufs) {
		for (let c = 0; c < 2; c++) out.getChannelData(c).set(b.getChannelData(Math.min(c, b.numberOfChannels - 1)), o);
		o += b.length + gapFrames;
	}
	return out;
}

/**
 * Silence before each cue in `measureCues`, seconds. At time zero of a fresh context the mixer's
 * compressor holds the output down for its first tens of milliseconds, so a cue that peaks early
 * read 10 to 14 dB low there (#416). By 0.25 s in it has settled, as it has in play. Where a cue
 * lands against the noise and the compressor's timing still moves its peak by a decibel or so,
 * so each cue is measured after both lead-ins and keeps the louder reading.
 */
export const MEASURE_LEAD_INS = [0.25, 1];

/**
 * Render every cue, and every take of it, alone at the loudest the game allows (every slider at
 * 100%, strength at its 1.2 cap) and measure it, for the clipping and
 * length-budget checks in e2e/audio.spec.ts.
 */
export async function measureCues(): Promise<CueMeasure[]> {
	const loudest = { ...DEFAULT_SETTINGS, volume: 1, musicVolume: 1, sfxVolume: 1 };
	const out: CueMeasure[] = [];
	for (const [cue, def] of Object.entries(CUES) as [string, CueDef][]) {
		for (let take = 0; take < cueTakes(def).length; take++) {
			let peak = 0;
			let length = 0;
			for (const lead of MEASURE_LEAD_INS) {
				// Dry: the length budget is the cue's own sound, not the hall's echo of it.
				const buf = await renderHits([{ cue, at: lead, gain: 1.2, take }], lead + def.maxLength + 1, enginePlayer(loudest, 0, false));
				let last = 0;
				for (let c = 0; c < buf.numberOfChannels; c++) {
					const data = buf.getChannelData(c);
					for (let i = 0; i < data.length; i++) {
						const v = Math.abs(data[i]!);
						if (v > peak) peak = v;
						if (v > 0.001 && i > last) last = i;
					}
				}
				length = Math.max(length, last / buf.sampleRate - lead);
			}
			out.push({ cue: take ? `${cue} (take ${take + 1})` : cue, bus: def.bus, peak, length, maxLength: def.maxLength });
		}
	}
	return out;
}

/**
 * Render the music through a timeline of game states (`[seconds, state]`),
 * at the default settings. For PR samples and the CPU estimate. A third
 * entry of `true` marks the change as a room clear.
 */
export async function renderMusic(timeline: [number, MusicState, boolean?][], seconds: number, key = 0, sampleRate = 44100, samples = true): Promise<AudioBuffer> {
	const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
	// The music's recorded instruments (#474), as the game plays them once loaded.
	if (samples) await sampleBank(ac).loadMusic();
	const music = new Music(ac, new Mixer(ac, DEFAULT_SETTINGS), { key: () => key, noise: seeded(7), recorded: samples });
	const pending = [...timeline].sort((a, b) => a[0] - b[0]);
	for (let t = 0; t < seconds; t += 0.05) {
		while (pending.length && pending[0]![0] <= t + 0.3) {
			const [at, state, cleared] = pending.shift()!;
			music.setState(state, at, cleared);
		}
		music.update(t);
	}
	return ac.startRendering();
}

/**
 * Render cues over the music in one context, through the game's own mixer and
 * limiter, at the default settings: the mix checks in the listening pack.
 * `state` is one music state, or a timeline like `renderMusic`'s.
 */
export async function renderMix(state: MusicState | [number, MusicState, boolean?][], hits: Hit[], seconds: number, key = 0, sampleRate = 44100, samples = true): Promise<AudioBuffer> {
	const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
	if (samples) await Promise.all([sampleBank(ac).load(), sampleBank(ac).loadMusic()]);
	let now = 0;
	Object.defineProperty(ac, 'currentTime', { get: () => now });
	Object.defineProperty(ac, 'state', { get: () => 'running' });
	const engine = new AudioEngine(DEFAULT_SETTINGS, { target: null, offline: true, create: () => ac, clock: () => now, random: () => 0.5, key: () => key, noise: seeded(7) });
	let music: Music | null = null;
	engine.whenReady((c, mixer) => {
		music = new Music(c, mixer, { key: () => key, noise: seeded(7), recorded: samples });
		if (!Array.isArray(state)) music.setState(state, 0);
	});
	const states = Array.isArray(state) ? [...state].sort((a, b) => a[0] - b[0]) : [];
	// The engine makes its context on the first play: a silent tick at 0 builds it, and the music with it.
	engine.play('ui-move', { gain: 0 });
	const pending = [...hits].sort((a, b) => a.at - b.at);
	for (let t = 0; t < seconds; t += 0.05) {
		while (pending.length && pending[0]!.at <= t + 0.05) {
			const hit = pending.shift()!;
			now = hit.at;
			engine.play(hit.cue, { pan: hit.pan ?? 0, gain: hit.gain ?? 1, pitch: hit.pitch ?? 1 });
		}
		now = t;
		while (music && states.length && states[0]![0] <= t + 0.05) {
			const [at, next, cleared] = states.shift()!;
			(music as Music).setState(next, at, cleared);
		}
		(music as Music | null)?.update(t);
	}
	return ac.startRendering();
}

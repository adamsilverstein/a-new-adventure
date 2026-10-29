import { DEFAULT_SETTINGS } from '@core/settings';
import { AudioEngine } from './engine';

/** One cue on a render timeline. */
export interface Hit {
	cue: string;
	at: number;
	pan?: number;
	gain?: number;
}

/** Anything that plays cues at the context's current time: the engine, or M1's Sfx for a before/after. */
export type Player = (ac: OfflineAudioContext, hit: Hit) => void;

/**
 * Render a timeline of cues offline, for PR samples (#52 and later audio PRs).
 * Dev and tool use only: the game never imports this. `currentTime` is pinned
 * to each hit's time while it schedules, so players that read the clock (as
 * every cue does) land where the timeline says.
 */
export async function renderHits(hits: Hit[], seconds: number, player: Player = enginePlayer(), sampleRate = 44100): Promise<AudioBuffer> {
	const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
	let now = 0;
	Object.defineProperty(ac, 'currentTime', { get: () => now });
	Object.defineProperty(ac, 'state', { get: () => 'running' });
	for (const hit of [...hits].sort((a, b) => a.at - b.at)) {
		now = hit.at;
		player(ac, hit);
	}
	return ac.startRendering();
}

/** Plays hits through a fresh AudioEngine at the default settings, centred pitch. */
export function enginePlayer(): Player {
	let engine: AudioEngine | null = null;
	let clock = 0;
	return (ac, hit) => {
		engine ??= new AudioEngine(DEFAULT_SETTINGS, { target: null, offline: true, create: () => ac, clock: () => clock, random: () => 0.5 });
		clock = hit.at;
		engine.play(hit.cue, { pan: hit.pan ?? 0, gain: hit.gain ?? 1 });
	};
}

/** 16-bit PCM WAV of a rendered buffer. */
export function toWav(buf: AudioBuffer): Uint8Array {
	const channels = buf.numberOfChannels;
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
	const data = Array.from({ length: channels }, (_, c) => buf.getChannelData(c));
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

/** Seed Math.random (the noise bursts use it) so two renders draw the same noise. */
export function seedRandom(seed: number): () => void {
	const real = Math.random;
	let s = seed >>> 0;
	Math.random = () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return () => (Math.random = real);
}

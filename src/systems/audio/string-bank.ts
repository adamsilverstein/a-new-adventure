import { MUTED, NYLON, renderString, seededFor, SWELL, TWELVE, type StringVoice } from './strings';

/** The guitars the music and cues play (#262). */
export const VOICES = { nylon: NYLON, twelve: TWELVE, swell: SWELL, muted: MUTED } satisfies Record<string, StringVoice>;
export type VoiceId = keyof typeof VOICES;

/**
 * Notes render at this rate whatever the context's: a guitar has next to
 * nothing above 12 kHz, and it halves the memory and the render time.
 * WebAudio resamples on playback.
 */
export const STRING_RATE = 24000;

/**
 * Notes kept before the least recently played is dropped, about 0.3 MB
 * each: one key's score (55 notes) and cues (about 20) with room to
 * spare while the next heir's key warms up.
 */
export const MAX_NOTES = 96;

const keyOf = (voice: VoiceId, hz: number) => `${voice}:${Math.round(hz * 100)}`;

/** What the bank needs of a worker, so tests can hand it a stand-in. */
export type NoteWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

interface Job {
	id: number;
	voice: VoiceId;
	hz: number;
}

/**
 * Rendered notes for one context, by voice and pitch. `buffer` renders on
 * the spot if a note isn't ready; `warm` renders ahead in a worker when
 * the page can make one (the game), so scheduling never waits on it.
 * Offline renders and tests render inline.
 */
export class StringBank {
	private readonly notes = new Map<string, AudioBuffer>();
	private readonly pending = new Set<string>();
	private worker: NoteWorker | null = null;
	private nextId = 0;
	private readonly jobs = new Map<number, Job>();
	/** Notes rendered on the main thread because they weren't warm, for the debug hook. */
	inline = 0;
	/** Notes the worker rendered ahead. */
	ahead = 0;

	/** `makeWorker` builds the worker that renders ahead; null renders every note inline. */
	constructor(
		private readonly ac: BaseAudioContext,
		makeWorker: (() => NoteWorker) | null,
	) {
		if (makeWorker) {
			try {
				this.worker = makeWorker();
				this.worker.onmessage = (e: MessageEvent<{ id: number; data: Float32Array }>) => this.receive(e.data.id, e.data.data);
				this.worker.onerror = () => this.dropWorker();
			} catch {
				this.worker = null;
			}
		}
	}

	get size(): number {
		return this.notes.size;
	}

	has(voice: VoiceId, hz: number): boolean {
		return this.notes.has(keyOf(voice, hz));
	}

	/** The note's buffer, rendering it now if it isn't ready. */
	buffer(voice: VoiceId, hz: number): AudioBuffer {
		const key = keyOf(voice, hz);
		const hit = this.notes.get(key);
		if (hit) {
			// Most recently used last, for the eviction order.
			this.notes.delete(key);
			this.notes.set(key, hit);
			return hit;
		}
		this.inline++;
		return this.store(key, renderString(hz, VOICES[voice], STRING_RATE, 0.8, seededFor(key)));
	}

	/**
	 * Render these notes ahead, off the main thread when there's a worker.
	 * Notes already held count as just used, so the next key's notes evict
	 * the old key's, not these. Without a worker it does nothing.
	 */
	warm(voice: VoiceId, hzs: Iterable<number>): void {
		if (!this.worker) return;
		for (const hz of hzs) {
			const key = keyOf(voice, hz);
			const held = this.notes.get(key);
			if (held) {
				this.notes.delete(key);
				this.notes.set(key, held);
				continue;
			}
			if (this.pending.has(key)) continue;
			this.pending.add(key);
			const id = this.nextId++;
			this.jobs.set(id, { id, voice, hz });
			this.worker.postMessage({ id, hz, voice: VOICES[voice], rate: STRING_RATE, seed: key });
		}
	}

	snapshot() {
		return { notes: this.notes.size, ahead: this.ahead, inline: this.inline, pending: this.pending.size, worker: this.worker !== null };
	}

	dispose(): void {
		this.worker?.terminate();
		this.worker = null;
		this.notes.clear();
	}

	private receive(id: number, data: Float32Array): void {
		const job = this.jobs.get(id);
		if (!job) return;
		this.jobs.delete(id);
		const key = keyOf(job.voice, job.hz);
		this.pending.delete(key);
		this.ahead++;
		if (!this.notes.has(key)) this.store(key, data);
	}

	private dropWorker(): void {
		this.worker?.terminate();
		this.worker = null;
		this.pending.clear();
		this.jobs.clear();
	}

	private store(key: string, data: Float32Array): AudioBuffer {
		const buf = this.ac.createBuffer(1, data.length, STRING_RATE);
		buf.getChannelData(0).set(data);
		this.notes.set(key, buf);
		while (this.notes.size > MAX_NOTES) this.notes.delete(this.notes.keys().next().value!);
		return buf;
	}
}

const banks = new WeakMap<BaseAudioContext, StringBank>();

/** The one bank per context, shared by the music and the cues. Renders ahead in a worker only for a live AudioContext. */
export function stringBank(ac: BaseAudioContext): StringBank {
	let bank = banks.get(ac);
	if (!bank) {
		const live = typeof AudioContext !== 'undefined' && ac instanceof AudioContext && typeof Worker !== 'undefined';
		const makeWorker = () => new Worker(new URL('./strings.worker.ts', import.meta.url), { type: 'module' });
		banks.set(ac, (bank = new StringBank(ac, live ? makeWorker : null)));
	}
	return bank;
}

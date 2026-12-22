import { MusicLoader } from '../music-loader';
import { SAMPLES, type SampleId, type SampleRecipe } from './sources';

/** The built files, as asset URLs: Vite fingerprints and serves them. */
const FILES = import.meta.glob('./files/*.mp3', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const ALL_URLS: [string, string][] = Object.entries(FILES).map(([path, url]) => [path.slice('./files/'.length, -'.mp3'.length), url]);
const groupOf = (id: string) => (SAMPLES as Record<string, SampleRecipe>)[id]?.group ?? 'start';

/** The samples fetched at start: the sound effects. */
export const SAMPLE_URLS: Record<string, string> = Object.fromEntries(ALL_URLS.filter(([id]) => groupOf(id) === 'start'));
/** The music's instruments, fetched the first time the music needs them (`loadMusic`). */
export const MUSIC_SAMPLE_URLS: Record<string, string> = Object.fromEntries(ALL_URLS.filter(([id]) => groupOf(id) === 'music'));

/**
 * The recorded samples decoded on one context (#474). `load` fetches them all
 * once; until a file has decoded, `get` has nothing and the cue plays its
 * code-built sound instead. A file that fails to fetch or decode is tried
 * again on `retry()`, which audio/ calls on each room change, up to
 * `MUSIC_LOAD_TRIES` tries in all, the same as the music.
 */
export class SampleBank {
	private readonly buffers = new Map<string, AudioBuffer>();
	private readonly loaders = new Map<string, MusicLoader<AudioBuffer>>();
	private loading: Promise<void> | null = null;
	private loadingMusic: Promise<void> | null = null;

	constructor(
		private readonly ac: BaseAudioContext,
		private readonly urls: Record<string, string> = SAMPLE_URLS,
		private readonly musicUrls: Record<string, string> = MUSIC_SAMPLE_URLS,
	) {}

	/** Settles once each file's first try has, loaded or not. */
	load(): Promise<void> {
		this.loading ??= this.fetchAll(this.urls);
		return this.loading;
	}

	/** The music's instruments: fetched and decoded once, the first time it's asked for. */
	loadMusic(): Promise<void> {
		this.loadingMusic ??= this.fetchAll(this.musicUrls);
		return this.loadingMusic;
	}

	/** True once every music sample that will load has (none failed to fetch or decode). */
	get musicReady(): boolean {
		return Object.keys(this.musicUrls).length > 0 && Object.keys(this.musicUrls).every((id) => this.buffers.has(id));
	}

	/** Try again each file that failed and has tries left; one still loading is left to finish. */
	retry(): void {
		for (const loader of this.loaders.values()) loader.retry();
	}

	/** Settles once each file's first try has, loaded or not. */
	private fetchAll(urls: Record<string, string>): Promise<void> {
		return Promise.all(
			Object.entries(urls).map(([id, url]) => {
				const loader = new MusicLoader<AudioBuffer>({
					load: () => this.fetchOne(url),
					disposed: () => false,
					loaded: (buf) => this.buffers.set(id, trimLead(this.ac, buf)),
					// Nothing to report: the cue keeps its code-built sound until a try loads.
					failed: () => undefined,
				});
				this.loaders.set(id, loader);
				return loader.start();
			}),
		).then(() => undefined);
	}

	get(id: SampleId | string): AudioBuffer | undefined {
		return this.buffers.get(id);
	}

	/** Use `buffer` for `id`, as loading it would (tests, tools). */
	set(id: string, buffer: AudioBuffer): void {
		this.buffers.set(id, buffer);
	}

	get size(): number {
		return this.buffers.size;
	}

	private async fetchOne(url: string): Promise<AudioBuffer> {
		const p = fetchBytes(url);
		const bytes = await p;
		try {
			// decodeAudioData takes the buffer over, so each context decodes its own copy.
			return await this.ac.decodeAudioData(bytes.slice(0));
		} catch (err) {
			// Bytes that will not decode may be a cut-off download: the next try fetches them again.
			// Only these bytes, so a newer fetch made for another context is kept.
			forget(url, p);
			throw err;
		}
	}
}

const fetched = new Map<string, Promise<ArrayBuffer>>();

function forget(url: string, p: Promise<ArrayBuffer> | undefined): void {
	if (p && fetched.get(url) === p) fetched.delete(url);
}

/** The file's bytes, fetched once however many contexts decode it. A failed fetch is forgotten, so a retry fetches again. */
function fetchBytes(url: string): Promise<ArrayBuffer> {
	let p = fetched.get(url);
	if (!p) {
		const next = fetch(url).then((res) => {
			if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
			return res.arrayBuffer();
		});
		fetched.set(url, next);
		next.catch(() => forget(url, next));
		p = next;
	}
	return p;
}

/**
 * Start fetching every sample before there is a context to decode them on
 * (that waits for the first gesture), so they are ready sooner after it.
 */
export function prefetchSamples(urls: Record<string, string> = SAMPLE_URLS): void {
	for (const url of Object.values(urls)) fetchBytes(url).catch(() => undefined);
}

/**
 * Drop the silence an MP3 encoder puts before the sound (some browsers keep
 * it), so a hit lands when it is played: from 1 ms before the first sample
 * within 40 dB of the file's peak.
 */
export function trimLead(ac: BaseAudioContext, buf: AudioBuffer): AudioBuffer {
	const data = buf.getChannelData(0);
	let peak = 0;
	for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]!));
	const floor = peak * 0.01;
	let first = 0;
	while (first < data.length && Math.abs(data[first]!) <= floor) first++;
	first = Math.max(0, first - Math.round(buf.sampleRate * 0.001));
	if (first === 0) return buf;
	const out = ac.createBuffer(buf.numberOfChannels, buf.length - first, buf.sampleRate);
	for (let c = 0; c < buf.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(first));
	return out;
}

const banks = new WeakMap<BaseAudioContext, SampleBank>();

/** The bank for `ac`, made on first use. */
export function sampleBank(ac: BaseAudioContext): SampleBank {
	let bank = banks.get(ac);
	if (!bank) banks.set(ac, (bank = new SampleBank(ac)));
	return bank;
}

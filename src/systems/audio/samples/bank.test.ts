import { DEFAULT_SETTINGS } from '@core/settings';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../engine';
import { FakeAudioContext } from '../fake-context';
import { MUSIC_LOAD_TRIES } from '../music-loader';
import { SampleBank } from './bank';

const settle = () => new Promise((done) => setTimeout(done, 0));

let n = 0;

/** A context that decodes any bytes to a short buffer, and a fake fetch that answers from `results` in turn. */
function setup(results: ('ok' | 'fail' | 'hang')[]) {
	const ac = new FakeAudioContext().asContext();
	(ac as { decodeAudioData: unknown }).decodeAudioData = () => Promise.resolve(ac.createBuffer(1, 100, 8000));
	let i = 0;
	const release: (() => void)[] = [];
	const fetch = vi.fn(() => {
		const r = results[i++] ?? 'fail';
		const ok = { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) } as Response;
		if (r === 'ok') return Promise.resolve(ok);
		if (r === 'hang') return new Promise<Response>((done) => release.push(() => done(ok)));
		return Promise.reject(new TypeError('Failed to fetch'));
	});
	vi.stubGlobal('fetch', fetch);
	// Each test its own URL: fetched bytes are shared module-wide.
	const id = `retry-${++n}`;
	const bank = new SampleBank(ac, { [id]: `/samples/${id}.mp3` });
	return { ac, bank, id, fetch, release };
}

afterEach(() => vi.unstubAllGlobals());

describe('SampleBank retries a sample that fails to load', () => {
	it('loads on a retry after a failed fetch', async () => {
		const t = setup(['fail', 'ok']);
		await t.bank.load();
		expect(t.bank.get(t.id)).toBeUndefined();
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(2);
		expect(t.bank.get(t.id)).toBeDefined();
		// Loaded: nothing more is fetched.
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(2);
	});

	it('stops at the music cap when every fetch fails, leaving the cue on its code-built sound', async () => {
		const t = setup([]);
		await t.bank.load();
		for (let i = 0; i < MUSIC_LOAD_TRIES + 3; i++) {
			t.bank.retry();
			await settle();
		}
		expect(t.fetch).toHaveBeenCalledTimes(MUSIC_LOAD_TRIES);
		expect(t.bank.size).toBe(0);
	});

	it('never fetches a file twice at once', async () => {
		const t = setup(['hang']);
		const loaded = t.bank.load();
		t.bank.retry();
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(1);
		t.release[0]!();
		await loaded;
		expect(t.bank.get(t.id)).toBeDefined();
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(1);
	});

	it('does nothing before the first load', async () => {
		const t = setup(['ok']);
		t.bank.retry();
		await settle();
		expect(t.fetch).not.toHaveBeenCalled();
	});

	it('plays the code-built sound until a retried sample loads', async () => {
		const fake = new FakeAudioContext();
		const ac = fake.asContext();
		const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => ac, random: () => 0.5 });
		const fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
		vi.stubGlobal('fetch', fetch);
		e.play('ui-move', { gain: 0 }); // makes the context, which starts the bank loading
		await settle();
		const before = fake.sources.length;
		e.play('hit', { take: 0 });
		expect(fake.sources.slice(before).some((s) => s.kind === 'oscillator')).toBe(true);
		const calls = fetch.mock.calls.length;
		e.retrySamples();
		await settle();
		expect(fetch.mock.calls.length).toBeGreaterThan(calls);
	});

	it('fetches again on a retry after a 404', async () => {
		const ac = new FakeAudioContext().asContext();
		(ac as { decodeAudioData: unknown }).decodeAudioData = () => Promise.resolve(ac.createBuffer(1, 100, 8000));
		const ok = { ok: true, status: 200, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) } as Response;
		const missing = { ok: false, status: 404, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) } as Response;
		const fetch = vi.fn().mockResolvedValueOnce(missing).mockResolvedValueOnce(ok);
		vi.stubGlobal('fetch', fetch);
		const id = `retry-${++n}`;
		const bank = new SampleBank(ac, { [id]: `/samples/${id}.mp3` });
		await bank.load();
		expect(bank.get(id)).toBeUndefined();
		bank.retry();
		await settle();
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(bank.get(id)).toBeDefined();
	});

	it('fetches the bytes again on a retry after they fail to decode', async () => {
		const t = setup(['ok', 'ok']);
		const decode = vi.fn().mockRejectedValueOnce(new DOMException('Unable to decode', 'EncodingError')).mockResolvedValue(t.ac.createBuffer(1, 100, 8000));
		(t.ac as { decodeAudioData: unknown }).decodeAudioData = decode;
		await t.bank.load();
		expect(t.bank.get(t.id)).toBeUndefined();
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(2);
		expect(decode).toHaveBeenCalledTimes(2);
		expect(t.bank.get(t.id)).toBeDefined();
	});

	it('a failed decode forgets only the bytes it decoded, not a newer fetch made for another context', async () => {
		const t = setup(['ok', 'hang', 'ok']);
		// Context A's decode fails only when told to; context B's first decode fails at once.
		let failA!: () => void;
		(t.ac as { decodeAudioData: unknown }).decodeAudioData = () => new Promise((_, reject) => (failA = () => reject(new Error('cut off'))));
		const acB = new FakeAudioContext().asContext();
		const decodeB = vi.fn().mockRejectedValueOnce(new Error('cut off')).mockResolvedValue(acB.createBuffer(1, 100, 8000));
		(acB as { decodeAudioData: unknown }).decodeAudioData = decodeB;
		const bankB = new SampleBank(acB, { [t.id]: `/samples/${t.id}.mp3` });
		const loadedA = t.bank.load();
		await bankB.load();
		expect(t.fetch).toHaveBeenCalledTimes(1);
		// B's failed decode drops the first bytes; its retry starts a second fetch, still in flight.
		bankB.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(2);
		// A's decode of the first bytes fails now; the second fetch must stay cached.
		failA();
		await loadedA;
		t.release[0]!();
		await settle();
		expect(bankB.get(t.id)).toBeDefined();
		// A's retry reuses the second fetch's bytes rather than fetching a third time.
		(t.ac as { decodeAudioData: unknown }).decodeAudioData = () => Promise.resolve(t.ac.createBuffer(1, 100, 8000));
		t.bank.retry();
		await settle();
		expect(t.fetch).toHaveBeenCalledTimes(2);
		expect(t.bank.get(t.id)).toBeDefined();
	});
});

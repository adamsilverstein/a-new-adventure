import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it, vi } from 'vitest';
import { CUES, type CueDef } from './cues';
import { AudioEngine } from './engine';
import { FakeAudioContext } from './fake-context';
import { HALL_SEND, Mixer } from './mixer';
import { chimeKey } from './cues/chime';
import { Music, scoreNotes } from './music';
import { MAX_NOTES, StringBank, stringBank, STRING_RATE, type NoteWorker } from './string-bank';
import { MUTED, noteDamping, noteSustain, NYLON, renderString, seededFor, sympatheticStrings, TWELVE } from './strings';
import { makeNoise, Synth } from './synth';

/**
 * Tests here render guitar notes inline, up to about 150 ms each on an idle machine. On a loaded one (e2e and
 * other suites alongside) they ran past Vitest's 5 s default (#473), so this file gives them more room.
 */
vi.setConfig({ testTimeout: 30_000 });

const RATE = 16000;

/** Level of `hz` in `data` (Goertzel), over the first `seconds`. */
function level(data: Float32Array, hz: number, seconds = 0.4, from = 0): number {
	const w = (2 * Math.PI * hz) / RATE;
	const k = 2 * Math.cos(w);
	let s1 = 0;
	let s2 = 0;
	const start = Math.round(from * RATE);
	const n = Math.round(seconds * RATE);
	for (let i = start; i < start + n; i++) {
		const s0 = data[i]! + k * s1 - s2;
		s2 = s1;
		s1 = s0;
	}
	return Math.sqrt(s1 * s1 + s2 * s2 - k * s1 * s2) / n;
}

const rms = (data: Float32Array, from: number, to: number) => {
	let sum = 0;
	for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) sum += data[i]! ** 2;
	return Math.sqrt(sum / (Math.round(to * RATE) - Math.round(from * RATE)));
};

describe('the plucked string (#262)', () => {
	it('sounds at its pitch, not a neighbouring one', () => {
		const note = renderString(220, NYLON, RATE, 0.8, seededFor('a'));
		const at = level(note, 220);
		expect(at).toBeGreaterThan(level(note, 220 * Math.pow(2, 1 / 12)) * 4);
		expect(at).toBeGreaterThan(level(note, 220 * Math.pow(2, -1 / 12)) * 4);
	});

	it('rings and dies away, low strings longer than high ones', () => {
		const low = renderString(110, NYLON, RATE, 0.8, seededFor('a'));
		const high = renderString(660, NYLON, RATE, 0.8, seededFor('a'));
		expect(low.length).toBeGreaterThan(high.length);
		expect(rms(low, 3, 3.5)).toBeLessThan(rms(low, 0, 0.5) * 0.2);
		expect(rms(low, 1, 1.5)).toBeGreaterThan(rms(low, 0, 0.5) * 0.05);
		expect(noteSustain(NYLON, 110)).toBeGreaterThan(noteSustain(NYLON, 660));
	});

	it('loses its overtones first, as a real string does', () => {
		const note = renderString(196, NYLON, RATE, 0.8, seededFor('a'));
		const early = level(note, 196 * 4, 0.2) / level(note, 196, 0.2);
		const late = level(note, 196 * 4, 0.3, 1.5) / level(note, 196, 0.3, 1.5);
		expect(late).toBeLessThan(early);
		// Per second, not per trip along the string: a high note keeps its overtones about as long.
		expect(noteDamping(NYLON, 880)).toBeLessThan(noteDamping(NYLON, 110));
	});

	it('is darker plucked softly than hard', () => {
		const soft = renderString(196, NYLON, RATE, 0.1, seededFor('a'));
		const hard = renderString(196, NYLON, RATE, 1, seededFor('a'));
		const bright = (d: Float32Array) => [9, 11, 12, 13].reduce((sum, h) => sum + level(d, 196 * h, 0.1), 0) / level(d, 196, 0.1);
		expect(bright(hard)).toBeGreaterThan(bright(soft));
	});

	it('mutes short under the palm', () => {
		expect(renderString(82, MUTED, RATE, 0.8, seededFor('a')).length).toBeLessThan(RATE * 0.9);
	});

	it('peaks near full scale with no clicks or runaway', () => {
		for (const hz of [55, 130, 440, 1046]) {
			const note = renderString(hz, TWELVE, RATE, 1, seededFor('b'));
			const peak = Math.max(...note.map(Math.abs));
			expect(peak).toBeCloseTo(1, 5);
			expect(Math.abs(note[0]!)).toBeLessThan(0.01);
			expect(Math.abs(note.at(-1)!)).toBeLessThan(0.01);
			expect(note.every(Number.isFinite)).toBe(true);
		}
	});

	it('sets open strings ringing in sympathy only when their harmonics meet the note', () => {
		// An A sets the open A and E strings going; a B flat lines up with none of them.
		expect(sympatheticStrings(220)).toEqual(expect.arrayContaining([110, 329.63]));
		expect(sympatheticStrings(233.08)).toHaveLength(0);
	});

	it('plucks the same note the same way for the same seed, here or in the worker', () => {
		expect(renderString(330, NYLON, RATE, 0.8, seededFor('x'))).toEqual(renderString(330, NYLON, RATE, 0.8, seededFor('x')));
	});
});

describe('the string bank', () => {
	it('renders a note once and reuses it', () => {
		const ac = new FakeAudioContext();
		const bank = new StringBank(ac.asContext(), null);
		const a = bank.buffer('nylon', 261.63);
		expect(bank.buffer('nylon', 261.63)).toBe(a);
		expect(bank.inline).toBe(1);
		expect(a.sampleRate).toBe(STRING_RATE);
		expect(bank.buffer('twelve', 261.63)).not.toBe(a);
	});

	it('keeps memory bounded by dropping the note played longest ago', () => {
		const bank = new StringBank(new FakeAudioContext().asContext(), null);
		const first = bank.buffer('muted', 100);
		for (let i = 1; i <= MAX_NOTES; i++) bank.buffer('muted', 100 + i);
		expect(bank.size).toBe(MAX_NOTES);
		expect(bank.has('muted', 100)).toBe(false);
		expect(bank.buffer('muted', 100)).not.toBe(first);
	});

	/** A worker that answers at once with a tiny note, counting what it's asked for. */
	function standIn() {
		const asked: string[] = [];
		const worker = {
			onmessage: null,
			onerror: null,
			terminate() {},
			postMessage(msg: { id: number; seed: string }) {
				asked.push(msg.seed);
				(worker.onmessage as unknown as (e: { data: unknown }) => void)({ data: { id: msg.id, data: new Float32Array(8) } });
			},
		};
		return { asked, make: () => worker as unknown as NoteWorker };
	}

	it('keeps every note of the current key through a whole cycle of heirs, and back to the first', () => {
		const w = standIn();
		const bank = new StringBank(new FakeAudioContext().asContext(), w.make);
		const keys = [...Array.from({ length: 13 }, (_, i) => chimeKey(i + 1)), chimeKey(1), chimeKey(2)];
		for (const key of keys) {
			const notes = scoreNotes(key);
			for (const [voice, hzs] of notes) bank.warm(voice, hzs);
			const missing = [...notes].flatMap(([voice, hzs]) => [...hzs].filter((hz) => !bank.has(voice, hz)));
			expect(missing, `key ${key}`).toEqual([]);
		}
		expect(bank.size).toBeLessThanOrEqual(MAX_NOTES);
		// Coming back to a key whose notes were evicted renders them again.
		expect(w.asked.length).toBeGreaterThan(MAX_NOTES);
	});

	it('is one bank per context', () => {
		const ac = new FakeAudioContext().asContext();
		expect(stringBank(ac)).toBe(stringBank(ac));
	});
});

describe('warming the music', () => {
	it('warms each loop\'s key, including one that comes round again', () => {
		const ac = new FakeAudioContext();
		const keys = [0, 7, 0];
		let loop = 0;
		const music = new Music(ac.asContext(), new Mixer(ac.asContext(), DEFAULT_SETTINGS), { key: () => keys[Math.min(loop, 2)]!, noise: () => 0.5 });
		const warm = vi.spyOn(stringBank(ac.asContext()), 'warm');
		const loopSeconds = music.seq.timeOf(48) - music.seq.timeOf(0);
		for (let t = 0; t < loopSeconds * 2.5; t += 1 / 30) {
			loop = Math.floor((t + 0.5) / loopSeconds);
			ac.currentTime = t;
			music.update(t);
		}
		const c0 = [...scoreNotes(0).get('nylon')!][0]!;
		const warmedC0 = warm.mock.calls.filter(([voice, hzs]) => voice === 'nylon' && [...hzs].includes(c0)).length;
		expect(warmedC0).toBeGreaterThanOrEqual(2);
	});
});

describe('playing the guitar', () => {
	const setup = () => {
		const ac = new FakeAudioContext();
		const s = new Synth(ac.asContext(), makeNoise(ac.asContext()), ac.createGain() as unknown as AudioNode, () => 0.5);
		return { ac, s };
	};

	it('plays a note from the bank for its full ring', () => {
		const { ac, s } = setup();
		s.pluck(1, 'nylon', 196, 0.2);
		const src = ac.sources[0]!;
		expect(src.kind).toBe('buffer');
		expect(src.started).toBe(1);
		expect(src.stopped! - 1).toBeCloseTo((src.buffer as AudioBuffer).duration, 5);
	});

	it('stops the string with the hand, and swells it in with the volume', () => {
		const { ac, s } = setup();
		s.pluck(0, 'swell', 196, 0.2, { swell: 0.8, damp: 1 });
		expect(ac.sources[0]!.stopped).toBeLessThanOrEqual(1.5);
		const g = ac.gains.at(-1)!;
		expect(g.gain.target).toBe(0);
	});
});

describe('the hall (#262)', () => {
	it('gives every bus a send into one hall, and none when asked not to', () => {
		const ac = new FakeAudioContext();
		const mixer = new Mixer(ac.asContext(), DEFAULT_SETTINGS);
		for (const v of Object.values(HALL_SEND)) expect(ac.gains.some((g) => g.gain.value === v)).toBe(true);
		expect(mixer.send('sfx')).not.toBeNull();
		const dry = new Mixer(new FakeAudioContext().asContext(), DEFAULT_SETTINGS, { hall: false });
		expect(dry.send('sfx')).toBeNull();
	});

	it('moves a cue send with its slider', () => {
		const ac = new FakeAudioContext();
		const mixer = new Mixer(ac.asContext(), DEFAULT_SETTINGS);
		const send = mixer.send('sfx') as unknown as { gain: { target: number } };
		mixer.apply({ ...DEFAULT_SETTINGS, sfxVolume: 0.45 });
		expect(send.gain.target).toBeCloseTo(0.5);
	});
});

describe('cues on the guitar', () => {
	it('renders their notes ahead in the current key', () => {
		const ac = new FakeAudioContext();
		let key = 0;
		const engine = new AudioEngine(DEFAULT_SETTINGS, { target: null, offline: true, create: () => ac.asContext(), key: () => key });
		engine.play('ui-move', { gain: 0 });
		const warm = vi.spyOn(stringBank(ac.asContext()), 'warm');
		engine.warmCues();
		const first = warm.mock.calls.flatMap(([, hzs]) => [...hzs]);
		expect(first.length).toBeGreaterThan(5);
		engine.warmCues();
		expect(warm.mock.calls.flatMap(([, hzs]) => [...hzs])).toHaveLength(first.length);
		key = 7;
		engine.warmCues();
		const later = warm.mock.calls.flatMap(([, hzs]) => [...hzs]).slice(first.length);
		// The keyed cues move up a fifth; the bank's chord isn't keyed and stays.
		const fifth = later.filter((hz) => first.some((f) => Math.abs(hz / f - Math.pow(2, 7 / 12)) < 1e-9));
		expect(fifth.length).toBeGreaterThan(5);
	});

	it('marks every cue that plucks a string', () => {
		for (const [id, def] of Object.entries(CUES) as [string, CueDef][]) {
			let plucked = false;
			const listen = new Proxy({} as Synth, { get: (_, prop) => (prop === 'pluck' ? () => (plucked = true) : prop === 'ac' ? new FakeAudioContext() : () => ({ connect: () => ({}) })) });
			try {
				def.play(listen, 0, 1, 1);
			} catch {
				// Cues that build raw nodes don't play into the stand-in; they don't pluck either.
			}
			expect(plucked, id).toBe(!!def.strings);
		}
	});
});

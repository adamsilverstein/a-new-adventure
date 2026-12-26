import { readdirSync } from 'node:fs';
import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it } from 'vitest';
import { cueDef, cueTakes } from '../cues';
import { chimeKey, CHIME_CYCLE } from '../cues/chime';
import { AudioEngine } from '../engine';
import { FakeAudioContext } from '../fake-context';
import { MUSIC_SAMPLE_URLS, SampleBank, sampleBank, SAMPLE_URLS, trimLead } from './bank';
import { SAMPLE_GAIN } from './gains';
import { creditedSources, SAMPLES, SOURCES, type SampleRecipe } from './sources';

const FILES = new URL('./files/', import.meta.url);
const SANTOOR = ['santoor-d4', 'santoor-gs4', 'santoor-gs5'];

describe('recorded samples (#474)', () => {
	it('ships exactly the files the recipes build', () => {
		const onDisk = readdirSync(FILES)
			.filter((f) => f.endsWith('.mp3'))
			.map((f) => f.slice(0, -4))
			.sort();
		expect(onDisk).toEqual(Object.keys(SAMPLES).sort());
		expect([...Object.keys(SAMPLE_URLS), ...Object.keys(MUSIC_SAMPLE_URLS)].sort()).toEqual(onDisk);
		// The music's instruments load with the music, not at start.
		expect(Object.keys(SAMPLE_URLS).some((id) => /^(gtr|clar|vln)-/.test(id))).toBe(false);
	});

	it('credits every recording a sample uses, with its page, author and licence', () => {
		for (const [id, recipe] of Object.entries(SAMPLES) as [string, SampleRecipe][]) {
			for (const layer of recipe.layers) expect(SOURCES, `${id} uses ${layer.source}`).toHaveProperty(layer.source);
		}
		for (const s of Object.values(SOURCES)) {
			expect(s.url).toMatch(/^https:\/\//);
			expect(s.download).toMatch(/^https:\/\//);
			expect(s.author.length).toBeGreaterThan(0);
			expect(['CC0 1.0', 'Free for any use']).toContain(s.licence);
		}
	});

	it('lists no recording nothing uses, and each pack once', () => {
		const used = new Set(Object.values(SAMPLES).flatMap((r: SampleRecipe) => r.layers.map((l) => l.source)));
		expect(Object.keys(SOURCES).filter((id) => !used.has(id as never))).toEqual([]);
		const credits = creditedSources();
		expect(credits.filter((c) => c.title === '50 RPG sound effects')).toHaveLength(1);
		expect(new Set(credits.map((c) => `${c.title}|${c.url}`)).size).toBe(credits.length);
	});

	it('keeps each sample within its cue length budget', () => {
		const cueOf: Record<string, string> = { dash: 'whoosh', coin: 'jingle' };
		for (const [id, recipe] of Object.entries(SAMPLES) as [string, SampleRecipe][]) {
			// Pitched notes belong to no one cue: the music's play anywhere, and the chime's are checked below.
			if (recipe.note !== undefined) continue;
			const cue = cueOf[id] ?? id.replace(/-\d$/, '');
			const def = cueDef(cue)!;
			expect(def, id).toBeDefined();
			expect(cue in SAMPLE_GAIN, `${cue} has a gain`).toBe(true);
			// Played at the bottom of the cue's pitch spread, the sample runs longest.
			expect(recipe.length / (1 - def.jitter), id).toBeLessThanOrEqual(def.maxLength);
		}
	});

	it('plays a loaded sample at the cue pitch instead of the code-built sound', () => {
		const fake = new FakeAudioContext();
		const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => fake.asContext(), random: () => 1 });
		e.play('ui-move', { gain: 0 }); // makes the context
		const buf = fake.asContext().createBuffer(1, 1600, 8000);
		sampleBank(fake.asContext()).set('hit-1', buf);
		const before = fake.sources.length;
		e.play('hit', { take: 0 });
		const made = fake.sources.slice(before);
		expect(made).toHaveLength(1);
		expect(made[0]!.kind).toBe('buffer');
		expect(made[0]!.buffer).toBe(buf);
		// random() of 1 is the top of hit's 8% spread.
		expect(made[0]!.playbackRate.value).toBeCloseTo(1.08);
		expect(made[0]!.stopped).toBeCloseTo(0.2 / 1.08 + 0.01);
	});

	it('falls back to the code-built sound for a take whose sample has not loaded', () => {
		const fake = new FakeAudioContext();
		const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => fake.asContext(), random: () => 0.5 });
		e.play('ui-move', { gain: 0 });
		const before = fake.sources.length;
		e.play('hit', { take: 1 });
		expect(fake.sources.slice(before).some((s) => s.kind === 'oscillator')).toBe(true);
	});

	it('every take of a sampled cue asks for its own sample', () => {
		const asked: string[] = [];
		const listen = { sample: (_t: number, id: string) => (asked.push(id), true) } as never;
		for (const cue of ['swing', 'hit']) for (const play of cueTakes(cueDef(cue)!)) play(listen, 0, 1, 1);
		expect(asked).toEqual(['swing-1', 'swing-2', 'swing-3', 'hit-1', 'hit-2', 'hit-3']);
	});

	it('plays the heirloom chime on the santoor in every generation key, inside its length budget', () => {
		const def = cueDef('heirloom-chime')!;
		for (let generation = 1; generation <= CHIME_CYCLE; generation++) {
			const key = chimeKey(generation);
			const fake = new FakeAudioContext();
			const ac = fake.asContext();
			for (const id of SANTOOR) {
				const len = (SAMPLES as Record<string, SampleRecipe>)[id]!.length;
				sampleBank(ac).set(id, ac.createBuffer(1, Math.round(len * 8000), 8000));
			}
			const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => ac, random: () => 0.5, key: () => key });
			e.play('ui-move', { gain: 0 });
			const before = fake.sources.length;
			e.play('heirloom-chime');
			const made = fake.sources.slice(before);
			// Five motif notes and the low fifth, all recorded strikes.
			expect(made, `generation ${generation}`).toHaveLength(7);
			expect(made.every((s) => s.kind === 'buffer')).toBe(true);
			// The recordings stop at G#5, so the high do in F sharp is pitched up 10.4 semitones; nothing further.
			for (const s of made) expect(Math.abs(12 * Math.log2(s.playbackRate.value))).toBeLessThanOrEqual(10.5);
			expect(Math.max(...made.map((s) => s.stopped!)), `generation ${generation} length`).toBeLessThanOrEqual(def.maxLength);
		}
	});

	it('plays the music box until every santoor strike has loaded, so no note is pitched from a far one', () => {
		const fake = new FakeAudioContext();
		const ac = fake.asContext();
		const d4 = ac.createBuffer(1, 8000, 8000);
		sampleBank(ac).set('santoor-d4', d4);
		const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => ac, random: () => 0.5, key: () => 6 });
		e.play('ui-move', { gain: 0 });
		const before = fake.sources.length;
		e.play('heirloom-chime');
		const made = fake.sources.slice(before);
		expect(made.length).toBeGreaterThan(0);
		expect(made.some((s) => s.buffer === d4)).toBe(false);
	});

	it('plays the death sting on the music\'s instruments once every one has loaded, in every key, inside its length budget', () => {
		const def = cueDef('fallen')!;
		const ids = Object.keys(MUSIC_SAMPLE_URLS);
		for (let generation = 1; generation <= CHIME_CYCLE; generation++) {
			const fake = new FakeAudioContext();
			const ac = fake.asContext();
			const load = (id: string) => sampleBank(ac).set(id, ac.createBuffer(1, Math.round((SAMPLES as Record<string, SampleRecipe>)[id]!.length * 8000), 8000));
			for (const id of ids.slice(1)) load(id);
			let now = 0;
			const e = new AudioEngine(DEFAULT_SETTINGS, { target: null, create: () => ac, random: () => 0.5, key: () => chimeKey(generation), clock: () => now });
			e.play('ui-move', { gain: 0 });
			const recorded = (from: number) => fake.sources.slice(from).filter((s) => ids.some((id) => sampleBank(ac).get(id) === s.buffer));
			let from = fake.sources.length;
			e.play('fallen');
			expect(fake.sources.length, 'the code-built sting').toBeGreaterThan(from);
			expect(recorded(from), 'one instrument note still missing').toHaveLength(0);
			load(ids[0]!);
			now = 10;
			from = fake.sources.length;
			e.play('fallen');
			// Five clarinet notes, five on the guitar and the violin's one.
			expect(recorded(from), `generation ${generation}`).toHaveLength(11);
			expect(fake.sources.slice(from).filter((s) => s.kind === 'buffer')).toHaveLength(11);
			expect(Math.max(...fake.sources.slice(from).map((s) => s.stopped!)), `generation ${generation} length`).toBeLessThanOrEqual(def.maxLength);
		}
	});

	it('leaves a file that will not fetch or decode on the code-built sound', async () => {
		const fake = new FakeAudioContext();
		const bank = new SampleBank(fake.asContext(), { nothing: 'not a url' });
		await bank.load();
		expect(bank.size).toBe(0);
	});

	it('trims the silence an encoder leaves before the sound', () => {
		const ac = new FakeAudioContext().asContext();
		const buf = ac.createBuffer(1, 1000, 8000);
		buf.getChannelData(0)[400] = 0.5;
		const out = trimLead(ac, buf);
		// 1 ms (8 samples) before the sound.
		expect(out.length).toBe(1000 - 392);
		expect(out.getChannelData(0)[8]).toBe(0.5);
	});
});

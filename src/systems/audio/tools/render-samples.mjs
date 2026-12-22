/**
 * The listening pack for the recorded samples (#474), and their levels.
 * Offline only, in a muted headless browser, so nothing plays aloud.
 *
 *   node src/systems/audio/tools/render-samples.mjs <out-dir>
 *
 * Writes:
 * - 01-cues-before-after.wav: each sampled cue's takes, code-built then recorded.
 * - 02-in-play-before.wav and 03-in-play-after.wav: the same 24 s over the
 *   forest music (pots, coins, a door, a fight, a hurt, a chest), code-built
 *   then recorded, through the game's mixer at the default settings.
 * - 04-chime-before-after.wav: the heirloom chime in generation 1, code-built then on the santoor.
 * - 05-chime-generations.wav: the santoor chime in each of the twelve generations' keys, in order.
 * - 06-chest-chime-before.wav and 07-chest-chime-after.wav: opening the inherited chest over the village music.
 * - index.txt: what plays when, and the levels.
 *
 * And prints, per take, the loudness of both versions (RMS over the part
 * within 30 dB of its peak, dry) and the `SAMPLE_GAIN` that would match them.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const outDir = process.argv[2];
if (!outDir) throw new Error('usage: render-samples.mjs <out-dir>');
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5195);

/** Each sampled cue, how many takes it has, and its render window in seconds if longer than the default. */
const CUES = [
	['swing', 3],
	['hit', 3],
	['smash-pot', 1],
	['whoosh', 1],
	['jingle', 1],
	['chest-open', 1],
	['hurt', 1],
	['door', 1],
	['smash-crate', 1],
	['smash-stone', 1],
	['smash-bramble', 1],
	['smash-log', 1],
	['crunch', 3],
	['boom', 1],
	['thud', 1],
	['heirloom-chime', 1, 4.2],
];

/** A stretch of play: [cue, seconds after the previous, pan]. */
const PLAY = [
	['smash-pot', 1.0, -0.4],
	['jingle', 0.5, -0.4],
	['jingle', 0.15, -0.4],
	['jingle', 0.15, -0.3],
	['whoosh', 1.2, 0],
	['smash-pot', 0.7, 0.4],
	['door', 1.6, 0],
	['swing', 2.2, 0.2],
	['hit', 0.12, 0.3],
	['swing', 0.45, 0.2],
	['hit', 0.12, 0.3],
	['hurt', 0.9, 0],
	['whoosh', 0.8, -0.2],
	['swing', 0.6, -0.2],
	['hit', 0.12, -0.3],
	['swing', 0.4, -0.2],
	['hit', 0.12, -0.3],
	['swing', 0.4, -0.2],
	['crunch', 0.12, -0.3],
	['jingle', 1.4, 0],
	['jingle', 0.15, 0],
	['chest-open', 2.0, 0.2],
	['item-found', 0.6, 0.2],
	['smash-crate', 2.4, -0.3],
	['smash-bramble', 0.8, 0.3],
	['smash-log', 0.8, -0.1],
	['thud', 0.9, 0.2],
	['smash-stone', 0.6, 0.2],
	['boom', 1.2, 0],
];

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	await page.evaluate(async () => {
		const r = await import('/src/systems/audio/render.ts');
		const { DEFAULT_SETTINGS } = await import('/src/core/settings.ts');
		const b64 = (u8) => {
			let s = '';
			for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
			return btoa(s);
		};
		/** RMS in dB over the part within 30 dB of the peak (10 ms windows). */
		const level = (buf) => {
			const n = buf.length;
			const m = new Float32Array(n);
			for (let c = 0; c < buf.numberOfChannels; c++) {
				const d = buf.getChannelData(c);
				for (let i = 0; i < n; i++) m[i] += d[i] / buf.numberOfChannels;
			}
			const w = 441;
			const env = [];
			for (let i = 0; i + w <= n; i += w) {
				let s = 0;
				for (let j = i; j < i + w; j++) s += m[j] * m[j];
				env.push(s / w);
			}
			const top = Math.max(...env);
			const on = env.filter((e) => e > top * 1e-3);
			return +(10 * Math.log10(on.reduce((a, b) => a + b, 0) / on.length)).toFixed(1);
		};
		globalThis.__p = { r, DEFAULT_SETTINGS, b64, level };
	});

	const lines = [];
	// Each take, dry, code-built then recorded: the levels.
	const levels = await page.evaluate(async (cues) => {
		const { r, DEFAULT_SETTINGS, level } = globalThis.__p;
		const out = [];
		for (const [cue, takes, seconds = 2] of cues) {
			for (let take = 0; take < takes; take++) {
				const hit = [{ cue, at: 0.25, take }];
				const code = await r.renderHits(hit, seconds, r.enginePlayer(DEFAULT_SETTINGS, 0, false), 44100, false);
				const rec = await r.renderHits(hit, seconds, r.enginePlayer(DEFAULT_SETTINGS, 0, false), 44100, true);
				out.push({ cue, take, code: level(code), recorded: level(rec) });
			}
		}
		return out;
	}, CUES);
	lines.push('Levels, dry, RMS dB over the part within 30 dB of the peak:');
	for (const l of levels) lines.push(`  ${`${l.cue} take ${l.take + 1}`.padEnd(18)} code-built ${String(l.code).padStart(6)}  recorded ${String(l.recorded).padStart(6)}  (${(l.recorded - l.code).toFixed(1)} dB)`);
	const byCue = {};
	for (const l of levels) (byCue[l.cue] ??= []).push(l.code - l.recorded);
	lines.push('', 'Gain that would match the code-built level, times the current SAMPLE_GAIN:');
	for (const [cue, d] of Object.entries(byCue)) lines.push(`  ${cue.padEnd(12)} x${Math.pow(10, d.reduce((a, b) => a + b, 0) / d.length / 20).toFixed(2)}`);

	// 01: A/B per take, hall included, as the game plays them.
	const ab = await page.evaluate(async (cues) => {
		const { r, b64 } = globalThis.__p;
		const parts = [];
		const index = [];
		let t = 0;
		for (const [cue, takes, seconds = 1.6] of cues) {
			for (let take = 0; take < takes; take++) {
				for (const samples of [false, true]) {
					const buf = await r.renderHits([{ cue, at: 0.25, take }], seconds, r.enginePlayer(), 44100, samples);
					parts.push(buf);
					index.push(`${t.toFixed(1).padStart(5)} s  ${cue}${takes > 1 ? ` take ${take + 1}` : ''}, ${samples ? 'recorded' : 'code-built'}`);
					t += seconds + 0.3;
				}
			}
		}
		return { wav: b64(r.toWav(r.concat(parts, 0.3))), index };
	}, CUES);
	await writeFile(`${outDir}/01-cues-before-after.wav`, Buffer.from(ab.wav, 'base64'));
	lines.push('', '01-cues-before-after.wav (cue starts 0.25 s after each time):', ...ab.index.map((l) => `  ${l}`));

	// 02 and 03: the same stretch of play, before and after.
	let at = 1;
	const hits = PLAY.map(([cue, dt, pan]) => ({ cue, at: (at += dt), pan }));
	const F = { area: 'forest', enemies: 0, guardian: false, mourning: false };
	const timeline = [
		[0, F],
		[8.5, { ...F, enemies: 3 }],
		[17.5, F, true],
	];
	for (const [name, samples] of [
		['02-in-play-before', false],
		['03-in-play-after', true],
	]) {
		const wav = await page.evaluate(
			async ({ timeline, hits, samples }) => {
				const { r, b64 } = globalThis.__p;
				return b64(r.toWav(await r.renderMix(timeline, hits, 34, 0, 44100, samples)));
			},
			{ timeline, hits, samples },
		);
		await writeFile(`${outDir}/${name}.wav`, Buffer.from(wav, 'base64'));
	}
	lines.push('', '02-in-play-before.wav and 03-in-play-after.wav, over the forest music (a fight from 8.5 s to 17.5 s):', ...hits.map((h) => `  ${h.at.toFixed(2).padStart(6)} s  ${h.cue}`));
	// The heirloom chime (#474): before and after, every key, and in play at the chest.
	const chime = await page.evaluate(async () => {
		const { r, b64 } = globalThis.__p;
		const { chimeKey } = await import('/src/systems/audio/cues/chime.ts');
		const ab = [];
		for (const samples of [false, true]) ab.push(await r.renderHits([{ cue: 'heirloom-chime', at: 0.25 }], 4.2, r.enginePlayer(), 44100, samples));
		const gens = [];
		const keys = [];
		for (let gen = 1; gen <= 12; gen++) {
			keys.push(chimeKey(gen));
			gens.push(await r.renderHits([{ cue: 'heirloom-chime', at: 0.25, pitch: Math.pow(2, chimeKey(gen) / 12) }], 4.2, r.enginePlayer(), 44100, true));
		}
		const V = { area: 'village', enemies: 0, guardian: false, mourning: false };
		const chest = [
			{ cue: 'chest-open', at: 2, pan: 0.2 },
			{ cue: 'heirloom-chime', at: 2.35, pan: 0.2 },
		];
		const play = [];
		for (const samples of [false, true]) play.push(b64(r.toWav(await r.renderMix(V, chest, 8, 0, 44100, samples))));
		return { ab: b64(r.toWav(r.concat(ab, 0.5))), gens: b64(r.toWav(r.concat(gens, 0.3))), keys, play };
	});
	await writeFile(`${outDir}/04-chime-before-after.wav`, Buffer.from(chime.ab, 'base64'));
	await writeFile(`${outDir}/05-chime-generations.wav`, Buffer.from(chime.gens, 'base64'));
	await writeFile(`${outDir}/06-chest-chime-before.wav`, Buffer.from(chime.play[0], 'base64'));
	await writeFile(`${outDir}/07-chest-chime-after.wav`, Buffer.from(chime.play[1], 'base64'));
	const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
	lines.push(
		'',
		'04-chime-before-after.wav: generation 1, code-built at 0.25 s, the santoor at 4.95 s.',
		'05-chime-generations.wav, each 4.5 s apart, the chime starting 0.25 s in:',
		...chime.keys.map((k, i) => `  ${(i * 4.5).toFixed(1).padStart(5)} s  generation ${i + 1}, ${NAMES[(k + 12) % 12]} (${k >= 0 ? '+' : ''}${k})`),
		'',
		'06-chest-chime-before.wav and 07-chest-chime-after.wav: the inherited chest opens at 2 s over the village music, the chime 0.35 s later.',
	);
	await writeFile(`${outDir}/index.txt`, lines.join('\n') + '\n');
	console.log(lines.join('\n'));
} finally {
	await browser.close();
	await server.close();
}

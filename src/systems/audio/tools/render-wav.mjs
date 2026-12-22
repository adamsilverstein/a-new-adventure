/**
 * Render cues to WAV through an OfflineAudioContext, for PR samples.
 *
 *   node src/systems/audio/tools/render-wav.mjs [out-dir] [--before <git-ref>]
 *   node src/systems/audio/tools/render-wav.mjs [out-dir] --music
 *
 * With --music, writes only music-tour.wav: the music in the village, then
 * the forest, then a forest fight, 7 s each (mono), and prints how
 * long the offline render took.
 *
 * Writes, at the default settings:
 * - moments.wav: the M1 moments (pot smash, wall, chip, enemy hit, dash, hurt,
 *   coins) as the game plays them now, then a smash panned left, centre, right.
 * - catalogue.wav: every cue in the catalogue, one after another (mono, 32 kHz
 *   to keep the file small). The cue list with start times is printed and
 *   saved as catalogue.txt.
 * - heirloom-chime.wav: the chime in generations 1 to 4's keys (mono, 32 kHz).
 * With --before, also renders the moments through that ref's juice/sfx.ts (M1)
 * as m1-moments.wav, with the same seeded noise, and prints how far apart the
 * first 5.6 s are. When ffmpeg is on the PATH, each WAV becomes a 96 kbps MP3
 * (about a tenth of the size) and the WAV is deleted, so PR samples stay small.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const args = process.argv.slice(2);
const beforeAt = args.indexOf('--before');
const beforeRef = beforeAt >= 0 ? args.splice(beforeAt, 2)[1] : null;
const musicAt = args.indexOf('--music');
const musicOnly = musicAt >= 0 && args.splice(musicAt, 1).length > 0;
const outDir = args[0] ?? `${root}docs/pr-media/audio`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5192);
const m1File = `${root}src/systems/audio/tools/m1-sfx.tmp.ts`;

/** The M1 moments, each with the cue M1's juice/sfx.ts played for it. */
const MOMENTS = [
	{ cue: 'smash-pot', m1: 'crunch', at: 0 },
	{ cue: 'boom', m1: 'boom', at: 0.7 },
	{ cue: 'thud', m1: 'thud', at: 1.6 },
	{ cue: 'hit', m1: 'thud', at: 1.9 },
	{ cue: 'whoosh', m1: 'whoosh', at: 2.4 },
	{ cue: 'hurt', m1: 'hurt', at: 3.0 },
	{ cue: 'sparkle', m1: 'sparkle', at: 3.7 },
	...Array.from({ length: 8 }, (_, i) => ({ cue: 'jingle', m1: 'jingle', at: 4.2 + i * 0.12 })),
];
const COMPARE_SECONDS = 5.6;
const PAN = [
	{ cue: 'smash-pot', at: 5.8, pan: -0.6 },
	{ cue: 'smash-pot', at: 6.4, pan: 0 },
	{ cue: 'smash-pot', at: 7.0, pan: 0.6 },
];

/** Swap a WAV for an MP3 next to it when ffmpeg is available; returns the path kept. */
async function compress(wav) {
	try {
		const mp3 = wav.replace(/\.wav$/, '.mp3');
		execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', mp3]);
		await rm(wav);
		return mp3;
	} catch {
		return wav;
	}
}

await mkdir(outDir, { recursive: true });
if (beforeRef) await writeFile(m1File, execFileSync('git', ['show', `${beforeRef}:src/systems/juice/sfx.ts`], { cwd: root }));
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	if (musicOnly) {
		const tour = await page.evaluate(async () => {
			const r = await import('/src/systems/audio/render.ts');
			const v = { area: 'village', enemies: 0, guardian: false, mourning: false };
			const t0 = performance.now();
			const buf = await r.renderMusic([[0, v], [7, { ...v, area: 'forest' }], [14, { ...v, area: 'forest', enemies: 3 }]], 21, 0, 44100);
			const ms = performance.now() - t0;
			const u8 = r.toWav(buf, true);
			let s = '';
			for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
			return { ms, wav: btoa(s) };
		});
		await writeFile(`${outDir}/music-tour.wav`, Buffer.from(tour.wav, 'base64'));
		console.log(`wrote ${await compress(`${outDir}/music-tour.wav`)} (21 s rendered offline in ${tour.ms.toFixed(0)} ms)`);
		await browser.close();
		await server.close();
		process.exit(0);
	}
	const result = await page.evaluate(
		async ({ moments, pan, compare, withBefore }) => {
			const r = await import('/src/systems/audio/render.ts');
			const { CUES } = await import('/src/systems/audio/cues/index.ts');
			const { chimeKey } = await import('/src/systems/audio/cues/chime.ts');
			const b64 = (u8) => {
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				return btoa(s);
			};
			const seeded = async (seed, fn) => {
				const unseed = r.seedRandom(seed);
				try {
					return await fn();
				} finally {
					unseed();
				}
			};
			const out = {};
			const now = await seeded(7, () => r.renderHits([...moments, ...pan], 7.6));
			out.moments = b64(r.toWav(now));

			const parts = [];
			const list = [];
			let t = 0;
			for (const [cue, def] of Object.entries(CUES)) {
				parts.push(await seeded(11, () => r.renderHits([{ cue, at: 0.05 }], def.maxLength + 0.05, undefined, 32000)));
				list.push(`${t.toFixed(2)}s  ${cue}`);
				t += def.maxLength + 0.05 + 0.35;
			}
			out.catalogue = b64(r.toWav(r.concat(parts, 0.35), true));
			out.list = list.join('\n');

			const chimes = [];
			for (let gen = 1; gen <= 4; gen++) chimes.push(await seeded(13, () => r.renderHits([{ cue: 'heirloom-chime', at: 0.05, pitch: Math.pow(2, chimeKey(gen) / 12) }], CUES['heirloom-chime'].maxLength + 0.05, undefined, 32000)));
			out.chime = b64(r.toWav(r.concat(chimes, 0.6), true));

			if (withBefore) {
				const m1 = await import('/src/systems/audio/tools/m1-sfx.tmp.ts');
				const ladder = new m1.JingleLadder();
				let sfx = null;
				const player = (ac, hit) => {
					const g = globalThis;
					const Real = g.AudioContext;
					g.AudioContext = function () {
						return ac;
					};
					sfx ??= new m1.Sfx(null);
					sfx.play(hit.m1, hit.m1 === 'jingle' ? ladder.next(hit.at, 0) : 1, hit.gain ?? 1);
					g.AudioContext = Real;
				};
				const before = await seeded(7, () => r.renderHits(moments, compare, player));
				let maxDiff = 0;
				for (let c = 0; c < 2; c++) {
					const a = now.getChannelData(c);
					const b = before.getChannelData(c);
					for (let i = 0; i < b.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]));
				}
				out.before = b64(r.toWav(before));
				out.maxDiff = maxDiff;
			}
			return out;
		},
		{ moments: MOMENTS, pan: PAN, compare: COMPARE_SECONDS, withBefore: !!beforeRef },
	);
	const save = async (name, b64) => {
		await writeFile(`${outDir}/${name}`, Buffer.from(b64, 'base64'));
		console.log(`wrote ${await compress(`${outDir}/${name}`)}`);
	};
	await save('moments.wav', result.moments);
	await save('catalogue.wav', result.catalogue);
	await save('heirloom-chime.wav', result.chime);
	await writeFile(`${outDir}/catalogue.txt`, result.list + '\n');
	console.log(result.list);
	if (result.before) {
		await save('m1-moments.wav', result.before);
		console.log(`first ${COMPARE_SECONDS}s vs M1: max sample difference ${result.maxDiff.toExponential(2)}`);
	}
} finally {
	await browser.close();
	await server.close();
	if (beforeRef) await rm(m1File, { force: true });
}

/**
 * Render the cue catalogue to WAV through an OfflineAudioContext, for PR samples.
 *
 *   node src/systems/audio/tools/render-wav.mjs [out-dir] [--before <git-ref>]
 *
 * Writes after.wav (this branch's engine). With --before, also renders the same
 * timeline through that ref's juice/sfx.ts (M1) as before.wav, with the same
 * seeded noise, and prints how far apart the two are. When ffmpeg is on the
 * PATH, each WAV becomes a 96 kbps MP3 (about a tenth of the size) and the WAV
 * is deleted, so PR samples stay small in the repo.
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
const outDir = args[0] ?? `${root}docs/pr-media/52`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5192);
const m1File = `${root}src/systems/audio/tools/m1-sfx.tmp.ts`;

/** Every M1 cue, then a coin run, then a crunch left, centre and right. The pan tail is after-only. */
const HITS = [
	{ cue: 'crunch', at: 0 },
	{ cue: 'boom', at: 0.7 },
	{ cue: 'thud', at: 1.6 },
	{ cue: 'thud', at: 1.9 },
	{ cue: 'whoosh', at: 2.4 },
	{ cue: 'hurt', at: 3.0 },
	{ cue: 'sparkle', at: 3.7 },
	...Array.from({ length: 8 }, (_, i) => ({ cue: 'jingle', at: 4.2 + i * 0.12 })),
];
const COMPARE_SECONDS = 5.6;
const PAN = [
	{ cue: 'crunch', at: 5.8, pan: -0.6 },
	{ cue: 'crunch', at: 6.4, pan: 0 },
	{ cue: 'crunch', at: 7.0, pan: 0.6 },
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
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	const result = await page.evaluate(
		async ({ hits, pan, compare, withBefore }) => {
			const r = await import('/src/systems/audio/render.ts');
			const b64 = (u8) => {
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				return btoa(s);
			};
			let unseed = r.seedRandom(7);
			const after = await r.renderHits([...hits, ...pan], 7.6);
			unseed();
			const out = { after: b64(r.toWav(after)) };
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
					sfx.play(hit.cue, hit.cue === 'jingle' ? ladder.next(hit.at, 0) : 1, hit.gain ?? 1);
					g.AudioContext = Real;
				};
				unseed = r.seedRandom(7);
				const before = await r.renderHits(hits, compare, player);
				unseed();
				let maxDiff = 0;
				let peak = 0;
				for (let c = 0; c < 2; c++) {
					const a = after.getChannelData(c);
					const b = before.getChannelData(c);
					for (let i = 0; i < b.length; i++) {
						maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]));
						peak = Math.max(peak, Math.abs(b[i]));
					}
				}
				out.before = b64(r.toWav(before));
				out.maxDiff = maxDiff;
				out.peak = peak;
			}
			return out;
		},
		{ hits: HITS, pan: PAN, compare: COMPARE_SECONDS, withBefore: !!beforeRef },
	);
	await writeFile(`${outDir}/after.wav`, Buffer.from(result.after, 'base64'));
	console.log(`wrote ${await compress(`${outDir}/after.wav`)}`);
	if (result.before) {
		await writeFile(`${outDir}/before.wav`, Buffer.from(result.before, 'base64'));
		console.log(`wrote ${await compress(`${outDir}/before.wav`)}`);
		console.log(`first ${COMPARE_SECONDS}s: peak ${result.peak.toFixed(4)}, max sample difference ${result.maxDiff.toExponential(2)}`);
	}
} finally {
	await browser.close();
	await server.close();
	if (beforeRef) await rm(m1File, { force: true });
}

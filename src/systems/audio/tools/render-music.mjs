/**
 * Render short music clips for PR samples: the village, the forest, and a fight
 * that starts and ends in the village. Writes MP3 when ffmpeg is installed (small
 * enough to commit), WAV otherwise.
 *
 *   node src/systems/audio/tools/render-music.mjs [out-dir]
 */
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const outDir = process.argv[2] ?? `${root}docs/pr-media/67`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5193);

const calm = (area) => ({ area, enemies: 0, guardian: false });
const CLIPS = {
	village: { seconds: 20, cues: [{ at: 0, state: calm('village') }] },
	forest: { seconds: 16, cues: [{ at: 0, state: calm('forest') }] },
	fight: {
		seconds: 20,
		cues: [
			{ at: 0, state: calm('village') },
			{ at: 5, state: { area: 'village', enemies: 1, guardian: false } },
			{ at: 14, state: calm('village') },
		],
	},
};

let hasFfmpeg = true;
try {
	execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
	hasFfmpeg = false;
}

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	for (const [name, clip] of Object.entries(CLIPS)) {
		const { b64, ms } = await page.evaluate(async ({ clip }) => {
			const m = await import('/src/systems/audio/music/render.ts');
			const r = await import('/src/systems/audio/render.ts');
			const unseed = r.seedRandom(7);
			const t0 = performance.now();
			const buf = await m.renderMusic(clip.cues, clip.seconds);
			const ms = performance.now() - t0;
			unseed();
			const u8 = r.toWav(buf);
			let s = '';
			for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
			return { b64: btoa(s), ms };
		}, { clip });
		// Offline rendering runs as fast as it can, so this is roughly the share of one core the music costs live.
		console.log(`${name}: ${clip.seconds} s rendered in ${ms.toFixed(0)} ms (${((ms / 1000 / clip.seconds) * 100).toFixed(1)}% of real time)`);
		const wav = `${outDir}/${name}.wav`;
		await writeFile(wav, Buffer.from(b64, 'base64'));
		if (hasFfmpeg) {
			execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', `${outDir}/${name}.mp3`]);
			await rm(wav);
			console.log(`wrote ${outDir}/${name}.mp3`);
		} else console.log(`wrote ${wav}`);
	}
} finally {
	await browser.close();
	await server.close();
}

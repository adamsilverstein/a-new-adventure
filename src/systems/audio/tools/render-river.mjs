/**
 * The listening pack for the river on recorded instruments (#474): before and
 * after, in other keys, and in and out of a fight. Offline only, in a muted
 * headless browser, so nothing plays aloud.
 *
 *   node src/systems/audio/tools/render-river.mjs <out-dir>
 *
 * Prints each file's level (RMS from 3 s to 44 s, so the guest's rest is left out) and how far the blend
 * sits from the code-built river, the figure `RECORDED_GAIN` is set from.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const outDir = process.argv[2];
if (!outDir) throw new Error('usage: render-river.mjs <out-dir>');
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5194);

const R = { area: 'river', enemies: 0, guardian: false, mourning: false };
const F = { ...R, area: 'forest' };
/** [file, timeline, seconds, key, recorded, what it is]. */
const FILES = [
	['01-river-before', [[0, R]], 44, 0, false, 'the river as main plays it (generation 1, C), code-built'],
	['02-river-after', [[0, R]], 90, 0, true, 'the river on the recorded guitar, clarinet and violin (generation 1, C): the guest from 0 to 40 s, the guitar alone from 40 to 80 s, then the guest is due back'],
	['03-river-after-g', [[0, R]], 24, -5, true, 'the same in generation 2 (G, the lowest key)'],
	['04-river-after-f-sharp', [[0, R]], 24, 6, true, 'the same in generation 7 (F sharp, the highest key)'],
	['05-forest-to-river', [[0, F], [12, R]], 30, 0, true, 'the forest (code-built) then the river at 12 s'],
	['06-river-fight-and-back', [[0, R], [14, { ...R, enemies: 2 }], [24, R, true]], 36, 0, true, 'the river, a fight from 14 s (the code-built fight mix), cleared at 24 s, back to the blend'],
];

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
const lines = [];
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	const levels = {};
	for (const [name, timeline, seconds, key, recorded, what] of FILES) {
		const res = await page.evaluate(
			async ({ timeline, seconds, key, recorded }) => {
				const r = await import('/src/systems/audio/render.ts');
				const buf = await r.renderMusic(timeline, seconds, key, 44100, recorded);
				let sum = 0;
				let n = 0;
				let peak = 0;
				for (let c = 0; c < buf.numberOfChannels; c++) {
					const d = buf.getChannelData(c);
					for (let i = 3 * buf.sampleRate; i < Math.min(d.length, 44 * buf.sampleRate); i++) {
						sum += d[i] * d[i];
						n++;
						peak = Math.max(peak, Math.abs(d[i]));
					}
				}
				const u8 = r.toWav(buf);
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				return { wav: btoa(s), rms: +(10 * Math.log10(sum / n)).toFixed(1), peak: +(20 * Math.log10(peak)).toFixed(1) };
			},
			{ timeline, seconds, key, recorded },
		);
		await writeFile(`${outDir}/${name}.wav`, Buffer.from(res.wav, 'base64'));
		levels[name] = res.rms;
		lines.push(`${name}.wav (${seconds} s): ${what}. RMS ${res.rms} dB, peak ${res.peak} dBFS.`);
	}
	lines.push('', `The blend sits ${(levels['02-river-after'] - levels['01-river-before']).toFixed(1)} dB from the code-built river.`);
	await writeFile(`${outDir}/index.txt`, lines.join('\n') + '\n');
	console.log(lines.join('\n'));
} finally {
	await browser.close();
	await server.close();
}

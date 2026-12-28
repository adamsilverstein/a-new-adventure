/**
 * The listening pack for the klezmer guest's moments (#474): the Old Stag, the
 * troll and the death sting. Offline only, in a muted headless browser, so
 * nothing plays aloud.
 *
 *   node src/systems/audio/tools/render-guests.mjs <out-dir> --label after [--root <checkout>]
 *
 * Renders the game code in `--root` (this checkout by default), so the same
 * timelines run on an older checkout with its own node_modules for the
 * "before". Prints each file's peak and RMS, the figures the recorded levels
 * are set from. A fight's RMS is from 3 s on, past the lift; the sting's is
 * over the part within 30 dB of its peak.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const flag = (name) => {
	const at = args.indexOf(name);
	return at >= 0 ? args.splice(at, 2)[1] : null;
};
const label = flag('--label') ?? 'after';
const root = `${resolve(flag('--root') ?? fileURLToPath(new URL('../../../../', import.meta.url)))}/`;
const outDir = args[0];
if (!outDir) throw new Error('usage: render-guests.mjs <out-dir> --label after [--root <checkout>]');
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5197);

const F = { area: 'forest', enemies: 0, guardian: false, mourning: false };
const R = { ...F, area: 'river' };
const fight = (s) => ({ ...s, guardian: true });
const cues = (list) => list.map(([at, cue, pan = 0]) => ({ at, cue, pan }));
/** A blow and its swing, at `at`. */
const blow = (at) => [[at, 'swing'], [at + 0.12, 'hit', 0.2]];
const generationKey = (g) => {
	const step = ((g - 1) * 7) % 12;
	return step > 6 ? step - 12 : step;
};

/** `music`: the music alone. `mix`: with cues, through the game's mixer. `hits`: cues alone. */
const FILES = [
	{ name: '01-stag-fight', kind: 'music', states: [[0, fight(F)]], seconds: 44 },
	{ name: '02-troll-fight', kind: 'music', states: [[0, fight(R)]], seconds: 44 },
	{
		name: '03-stag-in-play',
		kind: 'mix',
		states: [[0, F], [6, fight(F)], [36, F]],
		hits: cues([[6, 'guardian-call'], [11, 'guardian-paw', -0.2], [12.2, 'guardian-crash', 0.3], ...blow(13), ...blow(13.6), [18, 'guardian-snort'], ...blow(20), [25, 'guardian-paw', 0.2], [26.2, 'guardian-crash', -0.3], ...blow(27), ...blow(27.6), [36, 'guardian-kneel']]),
		seconds: 44,
	},
	{
		name: '04-troll-in-play',
		kind: 'mix',
		states: [[0, R], [8, fight(R)], [38, R]],
		hits: cues([[8, 'guardian-call'], [12, 'troll-heave'], [13, 'troll-slam'], ...blow(14), ...blow(14.6), [19, 'troll-grunt'], [23, 'troll-snort'], ...blow(25), [30, 'troll-heave'], [31, 'troll-slam'], ...blow(32), ...blow(32.6), [38, 'troll-sit']]),
		seconds: 50,
	},
	{ name: '05-death-sting', kind: 'hits', hits: cues([[0.25, 'fallen']]), seconds: 6 },
	{ name: '06-death-in-the-troll-fight', kind: 'mix', states: [[0, fight(R)], [12, { ...R, mourning: true }]], hits: cues([[12, 'hurt'], [12.35, 'fallen']]), seconds: 22 },
	{ name: '07-death-sting-12-keys', kind: 'keys', seconds: 60 },
	{ name: '08-stag-lowest-key', kind: 'music', states: [[0, fight(F)]], seconds: 14, key: -5 },
	{ name: '09-stag-highest-key', kind: 'music', states: [[0, fight(F)]], seconds: 14, key: 6 },
	{ name: '10-troll-lowest-key', kind: 'music', states: [[0, fight(R)]], seconds: 14, key: -5 },
	{ name: '11-troll-highest-key', kind: 'music', states: [[0, fight(R)]], seconds: 14, key: 6 },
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
	for (const f of FILES) {
		const keys = Array.from({ length: 12 }, (_, i) => generationKey(i + 1));
		const res = await page.evaluate(
			async ({ f, keys }) => {
				const r = await import('/src/systems/audio/render.ts');
				const { DEFAULT_SETTINGS } = await import('/src/core/settings.ts');
				let buf;
				if (f.kind === 'music') buf = await r.renderMusic(f.states, f.seconds, f.key ?? 0);
				else if (f.kind === 'mix') buf = await r.renderMix(f.states, f.hits, f.seconds);
				else if (f.kind === 'hits') buf = await r.renderHits(f.hits, f.seconds);
				else {
					const each = [];
					for (const key of keys) each.push(await r.renderHits([{ cue: 'fallen', at: 0.25 }], 5, r.enginePlayer(DEFAULT_SETTINGS, key)));
					buf = r.concat(each);
				}
				const from = f.kind === 'music' ? 3 * buf.sampleRate : 0;
				let peak = 0;
				const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
				for (const d of chans) for (let i = from; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
				let [a, b] = [from, buf.length - 1];
				if (f.kind === 'hits') {
					const loud = (i) => chans.some((d) => Math.abs(d[i]) > peak * 0.0316);
					while (a < b && !loud(a)) a++;
					while (b > a && !loud(b)) b--;
				}
				let sum = 0;
				for (const d of chans) for (let i = a; i <= b; i++) sum += d[i] * d[i];
				const u8 = r.toWav(buf);
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				const db = (x) => (20 * Math.log10(x)).toFixed(1);
				return { wav: btoa(s), rms: db(Math.sqrt(sum / ((b - a + 1) * chans.length))), peak: db(peak) };
			},
			{ f, keys },
		);
		await writeFile(`${outDir}/${f.name}-${label}.wav`, Buffer.from(res.wav, 'base64'));
		lines.push(`${`${f.name}-${label}.wav`.padEnd(44)} RMS ${res.rms} dB, peak ${res.peak} dBFS`);
	}
	await writeFile(`${outDir}/levels-${label}.txt`, lines.join('\n') + '\n');
	console.log(lines.join('\n'));
} finally {
	await browser.close();
	await server.close();
}

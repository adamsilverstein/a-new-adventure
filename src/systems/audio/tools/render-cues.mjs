/**
 * Render named cues one by one, every take of each, as WAVs with an index and
 * measurements (#258). Offline only, in a muted headless browser, so nothing
 * plays aloud.
 *
 *   node src/systems/audio/tools/render-cues.mjs <out-dir> [--cues hit,crunch] [--compare thud,heal]
 *
 * Without --cues it renders the #258 set: the found item, Continue, the takes
 * of swing, hit and crunch, and the footsteps (each take, and a short walk on
 * each surface), then all of them in play over the village music.
 * --compare measures other cues alongside without writing them.
 *
 * Each WAV is the cue as the game plays it at the default settings, hall
 * included, and footsteps at the strength the game asks for them
 * (`STEP_GAIN`). The numbers are from a dry render at the same settings:
 * length to the last sample above -60 dB, peak and RMS in dB full scale, and
 * the spectral centroid. `apart` is how far a take's third-octave spectrum
 * is, in dB on average, from the cue's first take.
 *
 * Every cue starts a quarter of a second in. An offline context's limiter
 * holds its output down for its first few tens of milliseconds, so a cue
 * rendered at time zero reads up to 13 dB quieter than the game plays it.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => {
	const at = args.indexOf(name);
	return at >= 0 ? args.splice(at, 2)[1] : null;
};
const STEPS = ['step-earth', 'step-leaf', 'step-gravel', 'step-stone'];
const picked = flag('--cues')?.split(',');
const cues = picked ?? ['item-found', 'continue', 'swing', 'hit', 'crunch', ...STEPS];
const compare = flag('--compare')?.split(',') ?? [];
const outDir = args[0];
if (!outDir) throw new Error('usage: render-cues.mjs <out-dir> [--cues a,b] [--compare c,d]');
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5196);
/** Seconds of silence before the first cue. */
const LEAD = 0.25;

const IN_PLAY =
	'over the village music: a run, a chest and its item (4 s), a run into a fight of four swings, three hits and a crunch (8 s), a run on, a fall (13 s), the new heir (17.5 s), Continue (20.5 s) and a run';

/** The #258 cues in play over the village music, footsteps at the game's own strength and pace. */
async function inPlay(page) {
	const gain = await page.evaluate(async () => (await import('/src/systems/audio/triggers.ts')).STEP_GAIN);
	const hits = [];
	const run = (from, to) => {
		for (let t = from; t < to; t += 0.24) hits.push({ cue: 'step-earth', at: t, gain });
	};
	const V = { area: 'village', enemies: 0, guardian: false, mourning: false };
	run(1, 3.4);
	hits.push({ cue: 'chest-open', at: 3.6, pan: 0.2 }, { cue: 'item-found', at: 4.2, pan: 0.2 });
	run(6.5, 12);
	for (const [i, cue] of ['hit', 'hit', 'hit', 'crunch'].entries()) hits.push({ cue: 'swing', at: 8 + i * 0.5 }, { cue, at: 8.12 + i * 0.5, pan: 0.3 });
	hits.push({ cue: 'hurt', at: 13 }, { cue: 'fallen', at: 13.35 }, { cue: 'new-heir', at: 17.5 }, { cue: 'continue', at: 20.5 });
	run(21, 23);
	return {
		states: [
			[0, V],
			[7.5, { ...V, enemies: 1 }],
			[9.7, V, true],
			[13, { ...V, mourning: true }],
			[20.5, V],
		],
		hits,
		seconds: 25,
	};
}

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
const rows = [];
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);

	/** Render `hits` dry and measure them; with `wav`, also render them through the hall and return the file. */
	const render = (hits, seconds, wav) =>
		page.evaluate(
			async ({ hits, seconds, wav, lead }) => {
				const r = await import('/src/systems/audio/render.ts');
				const { DEFAULT_SETTINGS } = await import('/src/core/settings.ts');
				hits = hits.map((h) => ({ ...h, at: h.at + lead }));
				seconds += lead;
				const dry = await r.renderHits(hits, seconds, r.enginePlayer(DEFAULT_SETTINGS, 0, false));
				const rate = dry.sampleRate;
				const mono = new Float32Array(dry.length);
				let peak = 0;
				for (let c = 0; c < dry.numberOfChannels; c++) {
					const d = dry.getChannelData(c);
					for (let i = 0; i < d.length; i++) {
						peak = Math.max(peak, Math.abs(d[i]));
						mono[i] += d[i] / dry.numberOfChannels;
					}
				}
				const first = Math.round(lead * rate);
				let last = first;
				for (let i = first; i < mono.length; i++) if (Math.abs(mono[i]) > 0.001) last = i;
				let sum = 0;
				for (let i = first; i <= last; i++) sum += mono[i] * mono[i];
				// Radix-2 FFT of the sounding part.
				let n = 1;
				while (n < last - first + 1) n *= 2;
				const re = new Float64Array(n);
				const im = new Float64Array(n);
				re.set(mono.subarray(first, last + 1));
				for (let i = 1, j = 0; i < n; i++) {
					let bit = n >> 1;
					for (; j & bit; bit >>= 1) j ^= bit;
					j ^= bit;
					if (i < j) [re[i], re[j]] = [re[j], re[i]];
				}
				for (let len = 2; len <= n; len *= 2) {
					const ang = (-2 * Math.PI) / len;
					for (let i = 0; i < n; i += len) {
						for (let k = 0; k < len / 2; k++) {
							const cos = Math.cos(ang * k);
							const sin = Math.sin(ang * k);
							const a = i + k;
							const b = a + len / 2;
							const xr = re[b] * cos - im[b] * sin;
							const xi = re[b] * sin + im[b] * cos;
							re[b] = re[a] - xr;
							im[b] = im[a] - xi;
							re[a] += xr;
							im[a] += xi;
						}
					}
				}
				let weighted = 0;
				let total = 0;
				// Third-octave bands from 50 Hz to 12.5 kHz.
				const bands = new Float64Array(25);
				for (let k = 1; k < n / 2; k++) {
					const hz = (k * rate) / n;
					const power = re[k] * re[k] + im[k] * im[k];
					const mag = Math.sqrt(power);
					weighted += hz * mag;
					total += mag;
					const band = Math.round(3 * Math.log2(hz / 50));
					if (band >= 0 && band < bands.length) bands[band] += power;
				}
				const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -Infinity);
				const out = {
					length: +((last - first) / rate).toFixed(3),
					peakDb: db(peak),
					rmsDb: db(Math.sqrt(sum / (last - first + 1))),
					centroid: Math.round(weighted / total),
					bands: [...bands].map((p) => 10 * Math.log10(p + 1e-12)),
				};
				if (wav) {
					const u8 = r.toWav(await r.renderHits(hits, seconds + 1.5));
					let s = '';
					for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
					out.wav = btoa(s);
				}
				return out;
			},
			{ hits, seconds, wav, lead: LEAD },
		);

	const takesOf = (cue) =>
		page.evaluate(async (cue) => {
			const { cueDef, cueTakes } = await import('/src/systems/audio/cues/index.ts');
			const { STEP_GAIN } = await import('/src/systems/audio/triggers.ts');
			const def = cueDef(cue);
			return def ? { takes: cueTakes(def).length, maxLength: def.maxLength, gain: def.priority === 'low' ? STEP_GAIN : 1 } : null;
		}, cue);

	/** Mean distance in dB between two band spectra, over bands within 40 dB of either's loudest. */
	const apart = (a, b) => {
		const top = Math.max(...a, ...b);
		const used = a.map((_, i) => i).filter((i) => Math.max(a[i], b[i]) > top - 40);
		const level = (x) => used.reduce((s, i) => s + x[i], 0) / used.length;
		const [la, lb] = [level(a), level(b)];
		return +(used.reduce((s, i) => s + Math.abs(a[i] - la - (b[i] - lb)), 0) / used.length).toFixed(1);
	};

	let n = 0;
	for (const cue of [...cues, ...compare]) {
		const def = await takesOf(cue);
		if (!def) {
			console.error(`unknown cue ${cue}`);
			continue;
		}
		const write = cues.includes(cue);
		let first = null;
		for (let take = 0; take < def.takes; take++) {
			const m = await render([{ cue, at: 0, take, gain: def.gain }], def.maxLength + 0.5, write);
			first ??= m.bands;
			const label = def.takes > 1 ? `${cue}, take ${take + 1} of ${def.takes}` : cue;
			const row = { file: null, label, length: m.length, peakDb: m.peakDb, rmsDb: m.rmsDb, centroid: m.centroid, apart: take ? apart(first, m.bands) : null };
			if (write) {
				row.file = `${String(++n).padStart(2, '0')}-${cue}${def.takes > 1 ? `-take${take + 1}` : ''}.wav`;
				await writeFile(`${outDir}/${row.file}`, Buffer.from(m.wav, 'base64'));
			}
			rows.push(row);
		}
		// A step alone says little: also eight of them at a run's pace, left and right.
		if (write && STEPS.includes(cue)) {
			const hits = Array.from({ length: 8 }, (_, i) => ({ cue, at: i * 0.24, take: i % def.takes, gain: def.gain }));
			const m = await render(hits, 8 * 0.24 + 0.5, true);
			const row = { file: `${String(++n).padStart(2, '0')}-${cue}-walk.wav`, label: `${cue}, eight steps at a run`, length: m.length, peakDb: m.peakDb, rmsDb: m.rmsDb, centroid: m.centroid, apart: null };
			await writeFile(`${outDir}/${row.file}`, Buffer.from(m.wav, 'base64'));
			rows.push(row);
		}
	}
	if (!picked) {
		const file = `${String(++n).padStart(2, '0')}-in-play.wav`;
		const res = await page.evaluate(
			async ({ states, hits, seconds }) => {
				const r = await import('/src/systems/audio/render.ts');
				const u8 = r.toWav(await r.renderMix(states, hits, seconds));
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				return btoa(s);
			},
			await inPlay(page),
		);
		await writeFile(`${outDir}/${file}`, Buffer.from(res, 'base64'));
		rows.push({ file, label: IN_PLAY });
	}
} finally {
	await browser.close();
	await server.close();
}

const line = (r) =>
	r.length === undefined
		? `${r.file.padEnd(34)} ${r.label}`
		: `${(r.file ?? '(measured only)').padEnd(34)} ${r.label.padEnd(36)} ${String(r.length).padStart(6)} s  peak ${String(r.peakDb).padStart(6)} dB  rms ${String(r.rmsDb).padStart(6)} dB  centroid ${String(r.centroid).padStart(5)} Hz${r.apart === null ? '' : `  apart ${r.apart} dB`}`;
const text = [
	'file -> cue, with length, peak, RMS and spectral centroid (dry, default settings)',
	'Footsteps are at the strength the game plays them, so alone they are very quiet. "apart" is how far a take is from take 1.',
	'',
	...rows.map(line),
	'',
].join('\n');
await writeFile(`${outDir}/index.txt`, text);
console.log(text);

/**
 * Render the listening pack (#219): every music state, a run tour, mix
 * checks (cues over the music, through the game's mixer and limiter), the
 * whole cue catalogue and the chime in four keys. Offline only, in a muted
 * headless browser, so nothing plays aloud.
 *
 *   node src/systems/audio/tools/render-pack.mjs [out-dir] [--only 01,08,10] [--prefix after-]
 *
 * `--only` keeps the files whose number is listed; `--prefix` goes in front
 * of every file name, for before and after sets. Each WAV becomes a 160 kbps
 * MP3 when ffmpeg is on the PATH. The catalogue also writes a JSON list of
 * each cue's start time and peak, and every file's peak and RMS is printed.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => {
	const at = args.indexOf(name);
	return at >= 0 ? args.splice(at, 2)[1] : null;
};
const only = flag('--only')?.split(',') ?? null;
const prefix = flag('--prefix') ?? '';
const outDir = args[0] ?? `${root}docs/pr-media/audio-pack`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5197);
const wanted = (name) => !only || only.includes(name.slice(0, 2));

const V = { area: 'village', enemies: 0, guardian: false, mourning: false };
const F = { ...V, area: 'forest' };
/** [file, timeline of [seconds, state], length]. */
const MUSIC = [
	['01-music-village-calm', [[0, V]], 60],
	['02-music-forest-explore', [[0, F]], 50],
	['03-music-village-fight', [[0, { ...V, enemies: 3 }]], 40],
	['04-music-forest-fight', [[0, { ...F, enemies: 3 }]], 40],
	['05-music-guardian-fight', [[0, { ...F, guardian: true }]], 45],
	['06-music-fallen', [[0, { ...F, mourning: true }]], 30],
	[
		'07-music-run-tour',
		[
			[0, V],
			[22, F],
			[40, { ...F, enemies: 3 }],
			[56, F, true],
			[66, { ...F, guardian: true }],
			[86, { ...F, guardian: true, mourning: true }],
			[98, V],
		],
		120,
	],
];

/** A cue timeline built by `add(cue, gap after, pan)`. */
function timeline(build) {
	const hits = [];
	let t = 1.5;
	build((cue, dt, pan = 0) => {
		hits.push({ cue, at: t, pan });
		t += dt;
	});
	return hits;
}

const fightHits = timeline((add) => {
	add('rusher-tell', 0.6, 0.4);
	add('swing', 0.25);
	add('hit', 0.5, 0.3);
	add('swing', 0.25);
	add('hit', 0.3, 0.3);
	add('crunch', 1.2, 0.3);
	add('whoosh', 0.8, -0.2);
	add('caster-tell', 0.9, -0.5);
	add('caster-shot', 0.6, -0.5);
	add('hurt', 1.2);
	add('swarm-buzz', 1.0, 0.5);
	add('swing', 0.3, 0.2);
	add('crunch', 0.25, 0.5);
	add('swing', 0.3, 0.2);
	add('crunch', 1.2, 0.5);
	add('ember-cast', 0.4, 0);
	add('boom', 0.2, -0.3);
	add('ember-burn', 1.4, -0.3);
	add('sparkle', 0.5, 0.2);
	for (let i = 0; i < 8; i++) add('jingle', 0.12, 0.2);
});

const villageHits = timeline((add) => {
	add('swing', 0.2, -0.4);
	add('smash-pot', 0.8, -0.4);
	add('swing', 0.2, 0.4);
	add('smash-crate', 0.9, 0.4);
	add('sparkle', 0.4, 0.4);
	for (let i = 0; i < 6; i++) add('jingle', 0.12, 0.4);
	add('door', 1.6, 0);
	add('chest-open', 0.35, 0.2);
	add('heirloom-chime', 4, 0.2);
	add('bank', 3, 0);
	add('ui-open', 0.6);
	add('ui-move', 0.3);
	add('ui-move', 0.3);
	add('ui-close', 1.5);
});

/** The run's story beats (#219) as they land in play, over the forest music. */
const momentHits = timeline((add) => {
	add('hit', 0.3, 0.3);
	add('crunch', 0.5, 0.3);
	add('room-clear', 1.6, 0);
	add('sparkle', 2.8, 0.3);
	add('coin-glint', 2.8, 0.3);
	add('coin-glint', 1.5, 0.3);
	add('heal', 2, 0);
	add('blocked', 0.8, 0);
	add('blocked', 1.5, 0);
	add('hurt', 0.35, 0);
	add('fallen', 5, 0);
	add('new-heir', 3, 0);
});

/** A fight from the first spawn to the last crunch (#256): the lift in, then the drums handing over to room-clear. */
const clearHits = (() => {
	const hits = timeline((add) => {
		add('rusher-tell', 0.6, 0.4);
		add('swing', 0.25);
		add('hit', 0.5, 0.3);
		add('swing', 0.25);
		add('crunch', 2.5, 0.3);
		add('caster-tell', 0.9, -0.5);
		add('caster-shot', 1.5, -0.5);
		add('swing', 0.3, -0.3);
		add('hit', 0.6, -0.3);
		add('swing', 0.3, -0.3);
		add('crunch', 2, -0.3);
		add('swing', 0.3, 0.2);
		add('crunch', 0, 0.2);
	}).map((h) => ({ ...h, at: h.at + 4 }));
	const last = hits.at(-1).at;
	return { hits: [...hits, { cue: 'room-clear', at: last + 0.5 }], clear: last };
})();

/** [file, music state or timeline, cues, length]. */
const MIXES = [
	['08-mix-forest-fight', { ...F, enemies: 3 }, fightHits, 18],
	['09-mix-village-life', V, villageHits, 20],
	['12-mix-new-moments', F, momentHits, 26],
	['13-mix-fight-to-clear', [[0, F], [5, { ...F, enemies: 3 }], [clearHits.clear, F, true]], clearHits.hits, clearHits.clear + 8],
];

async function compress(wav) {
	try {
		const mp3 = wav.replace(/\.wav$/, '.mp3');
		execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '160k', mp3]);
		await rm(wav);
		return mp3;
	} catch {
		return wav;
	}
}

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	await page.evaluate(async () => {
		const g = globalThis;
		const r = await import('/src/systems/audio/render.ts');
		const { CUES } = await import('/src/systems/audio/cues/index.ts');
		const { chimeKey } = await import('/src/systems/audio/cues/chime.ts');
		const b64 = (u8) => {
			let s = '';
			for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
			return btoa(s);
		};
		/** Peak and RMS in dB, from frame `from` on. */
		const stat = (buf, from = 0) => {
			let peak = 0;
			let sum = 0;
			let n = 0;
			for (let c = 0; c < buf.numberOfChannels; c++) {
				const d = buf.getChannelData(c);
				for (let i = from; i < d.length; i++) {
					peak = Math.max(peak, Math.abs(d[i]));
					sum += d[i] * d[i];
					n++;
				}
			}
			const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -Infinity);
			return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / n)) };
		};
		g.__pack = { r, CUES, chimeKey, b64, stat };
	});
	const save = async (name, b64, info) => {
		const wav = `${outDir}/${prefix}${name}.wav`;
		await writeFile(wav, Buffer.from(b64, 'base64'));
		console.log(`wrote ${await compress(wav)}`, JSON.stringify(info));
	};

	for (const [name, timeline, seconds] of MUSIC) {
		if (!wanted(name)) continue;
		const res = await page.evaluate(
			async ({ timeline, seconds }) => {
				const { r, b64, stat } = globalThis.__pack;
				const buf = await r.renderMusic(timeline, seconds, 0, 44100);
				// Skip the first 3 s of fade-in for the level.
				return { wav: b64(r.toWav(buf)), stat: stat(buf, buf.sampleRate * 3) };
			},
			{ timeline, seconds },
		);
		await save(name, res.wav, { seconds, ...res.stat });
	}

	for (const [name, state, hits, seconds] of MIXES) {
		if (!wanted(name)) continue;
		const res = await page.evaluate(
			async ({ state, hits, seconds }) => {
				const { r, b64, stat } = globalThis.__pack;
				const buf = await r.renderMix(state, hits, seconds);
				return { wav: b64(r.toWav(buf)), stat: stat(buf) };
			},
			{ state, hits, seconds },
		);
		await save(name, res.wav, { seconds, ...res.stat });
	}

	if (wanted('10')) {
		const cat = await page.evaluate(async () => {
			const { r, CUES, b64, stat } = globalThis.__pack;
			const parts = [];
			const list = [];
			const gap = 0.9;
			let t = 0;
			for (const [cue, def] of Object.entries(CUES)) {
				const len = def.maxLength + 0.05;
				const buf = await r.renderHits([{ cue, at: 0.05 }], len);
				parts.push(buf);
				list.push({ at: +t.toFixed(2), cue, bus: def.bus, ...stat(buf) });
				t += len + gap;
			}
			const all = r.concat(parts, gap);
			return { wav: b64(r.toWav(all)), list, seconds: +all.duration.toFixed(1) };
		});
		await save('10-sfx-catalogue', cat.wav, { seconds: cat.seconds });
		await writeFile(`${outDir}/${prefix}10-sfx-catalogue.json`, JSON.stringify(cat.list, null, 1) + '\n');
	}

	if (wanted('11')) {
		const chime = await page.evaluate(async () => {
			const { r, chimeKey, b64 } = globalThis.__pack;
			const parts = [];
			for (let gen = 1; gen <= 4; gen++) parts.push(await r.renderHits([{ cue: 'heirloom-chime', at: 0.05, pitch: Math.pow(2, chimeKey(gen) / 12) }], 3.4));
			const all = r.concat(parts, 0.8);
			return { wav: b64(r.toWav(all)), seconds: +all.duration.toFixed(1) };
		});
		await save('11-heirloom-chime-4-generations', chime.wav, { seconds: chime.seconds });
	}
} finally {
	await browser.close();
	await server.close();
}

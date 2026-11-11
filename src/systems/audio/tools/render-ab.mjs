/**
 * Render the short A/B listening pack (#262): one village phrase, one forest
 * phrase, a forest fight from first spawn to `room-clear`, and the musical
 * moment cues, each as a WAV. From #283 also the river: a phrase with its
 * water bed, the troll's fight on the bridge, and every troll cue. Offline
 * only, in a muted headless browser, so nothing plays aloud. Run it once on
 * the old code with `--prefix before-` and once on the new code with
 * `--prefix after-`.
 *
 *   node src/systems/audio/tools/render-ab.mjs <out-dir> [--prefix after-] [--only 05,06]
 *
 * Uses only render.ts (`renderMusic`, `renderMix`), so it runs against older refs too.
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
const only = flag('--only')?.split(',') ?? null;
const prefix = flag('--prefix') ?? '';
const outDir = args[0] ?? `${root}docs/pr-media/audio-ab`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5198);
const wanted = (name) => !only || only.includes(name.slice(0, 2));

const V = { area: 'village', enemies: 0, guardian: false, mourning: false };
const F = { ...V, area: 'forest' };

/** A cue timeline built by `add(cue, gap after, pan)`, starting at `from`. */
function timeline(from, build) {
	const hits = [];
	let t = from;
	build((cue, dt, pan = 0) => {
		hits.push({ cue, at: t, pan });
		t += dt;
	});
	return hits;
}

/** A small forest fight: two rushers and a caster, the last crunch, then the room-clear cue. */
const fight = (() => {
	const hits = timeline(6, (add) => {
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
		add('hurt', 1.6, 0);
		add('swing', 0.3, 0.2);
		add('crunch', 0, 0.2);
	});
	const last = hits.at(-1).at;
	return { hits: [...hits, { cue: 'room-clear', at: last + 0.5 }], clear: last };
})();

/** The musical moments, spaced out over the village music. */
const moments = timeline(1.5, (add) => {
	add('chest-open', 0.35, 0.2);
	add('heirloom-chime', 4.5, 0.2);
	add('heal', 3, 0);
	add('room-clear', 3.5, 0);
	add('hurt', 0.35, 0);
	add('fallen', 5.5, 0);
	add('new-heir', 4, 0);
});

const R = { ...V, area: 'river' };

/** The troll on the bridge (#283): a slam that breaks a plank, the lob and sweep tells, a missed slam stuck, the yield. */
const troll = timeline(5, (add) => {
	add('troll-heave', 1.0, 0.1);
	add('troll-slam', 0.05, 0.1);
	add('plank-break', 1.6, 0.3);
	add('swing', 0.25, 0);
	add('hit', 1.4, 0.1);
	add('troll-snort', 0.6, 0.1);
	add('whoosh', 1.4, -0.3);
	add('troll-grunt', 2.2, 0.2);
	add('troll-heave', 1.0, 0);
	add('troll-stuck', 0.4, 0);
	add('swing', 0.25, 0);
	add('hit', 0.4, 0);
	add('swing', 0.25, 0);
	add('hit', 1.6, 0);
	add('troll-sit', 0, 0);
});

/** Every troll cue on its own, over the river, in the brief's order. */
const trollCues = timeline(1.5, (add) => {
	for (const cue of ['troll-heave', 'troll-slam', 'troll-grunt', 'troll-snort', 'troll-stuck', 'troll-sit', 'troll-fall', 'troll-laugh', 'toll-coins', 'plank-break', 'river-seal-crack']) {
		add(cue, cue === 'troll-sit' || cue === 'troll-fall' ? 3.6 : 2.2, 0);
	}
});

/** [file, music state or timeline, cues, seconds]. Music-only phrases have no cues. */
const PACK = [
	['01-village-phrase', [[0, V]], [], 36],
	['02-forest-phrase', [[0, F]], [], 36],
	['03-forest-fight', [[0, F], [4, { ...F, enemies: 3 }], [fight.clear, F, true]], fight.hits, fight.clear + 9],
	['04-moments', [[0, { ...V, mourning: true }]], moments, 26],
	['05-river-phrase', [[0, R]], [], 40],
	['06-troll-fight', [[0, R], [4, { ...R, guardian: true }], [troll.at(-1).at, R]], troll, troll.at(-1).at + 6],
	['07-troll-cues', [[0, R]], trollCues, trollCues.at(-1).at + 3],
];

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);
	for (const [name, state, hits, seconds] of PACK) {
		if (!wanted(name)) continue;
		const res = await page.evaluate(
			async ({ state, hits, seconds }) => {
				const r = await import('/src/systems/audio/render.ts');
				const started = performance.now();
				const buf = hits.length ? await r.renderMix(state, hits, seconds) : await r.renderMusic(state, seconds);
				const ms = Math.round(performance.now() - started);
				let peak = 0;
				let sum = 0;
				let n = 0;
				for (let c = 0; c < buf.numberOfChannels; c++) {
					const d = buf.getChannelData(c);
					for (let i = buf.sampleRate * 2; i < d.length; i++) {
						peak = Math.max(peak, Math.abs(d[i]));
						sum += d[i] * d[i];
						n++;
					}
				}
				const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -Infinity);
				const u8 = r.toWav(buf);
				let s = '';
				for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
				return { wav: btoa(s), peakDb: db(peak), rmsDb: db(Math.sqrt(sum / n)), renderMs: ms };
			},
			{ state, hits, seconds },
		);
		const file = `${outDir}/${prefix}${name}.wav`;
		await writeFile(file, Buffer.from(res.wav, 'base64'));
		console.log(`wrote ${file}`, JSON.stringify({ seconds, peakDb: res.peakDb, rmsDb: res.rmsDb, renderMs: res.renderMs }));
	}
} finally {
	await browser.close();
	await server.close();
}

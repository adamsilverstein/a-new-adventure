/**
 * Render the score's listening pack (#257) as WAVs, with a plain text index
 * of what to listen for and what was measured: the whole two-minute calm
 * arrangement, the themes side by side, a passage shallow and deep, and low
 * health coming in and going out. Offline only, in a muted headless browser,
 * so nothing plays aloud.
 *
 *   node src/systems/audio/tools/render-score.mjs <out-dir> [--only 01,07] [--cost]
 *
 * `--only` keeps the files whose number is listed. `--cost` skips the WAVs
 * and prints only the cost figures (notes to render for a key and the time
 * that takes, and the scheduling time per frame); it uses nothing newer than
 * #262, so it also runs on older refs.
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
const has = (name) => {
	const at = args.indexOf(name);
	if (at >= 0) args.splice(at, 1);
	return at >= 0;
};
const only = flag('--only')?.split(',') ?? null;
const costOnly = has('--cost');
const outDir = args[0] ?? `${root}docs/pr-media/257`;
const port = Number(process.env.AUDIO_RENDER_PORT ?? 5199);
const wanted = (name) => !only || only.includes(name.slice(0, 2));

const V = { area: 'village', enemies: 0, guardian: false, mourning: false, depth: 0, wounded: false };
const F = { ...V, area: 'forest' };

/** Seconds: the lead-in before the first downbeat, one 16-bar section, and the silence between two takes in one file. */
const LEAD = 0.15;
const SECTION = 40;
const GAP = 1.5;
/** Each section cut from a longer render starts just before its downbeat. */
const cut = (s) => [s === 0 ? 0 : LEAD - 0.05 + s * SECTION, LEAD - 0.05 + (s + 1) * SECTION];

/**
 * The pack. `renders` are music timelines rendered once each; a file is a
 * list of `[render, from, to]` takes joined with a gap. `listen` goes in
 * the index under the file's name.
 */
const RENDERS = {
	village: { timeline: [[0, V]], seconds: 132 },
	villageDeep1: { timeline: [[0, { ...V, depth: 1 }]], seconds: 41 },
	villageDeep2: { timeline: [[0, { ...V, depth: 2 }]], seconds: 81 },
	forest: { timeline: [[0, F]], seconds: 41 },
	forestDeep1: { timeline: [[0, { ...F, depth: 1 }]], seconds: 41 },
	forestDeep2: { timeline: [[0, { ...F, depth: 2 }]], seconds: 41 },
	hurtVillage: { timeline: [[0, V], [10, { ...V, wounded: true }], [32.5, V]], seconds: 50, marks: [10, 32.5] },
	hurtFight: {
		timeline: [
			[0, { ...F, depth: 1 }],
			[6, { ...F, depth: 1, enemies: 3 }],
			[16, { ...F, depth: 1, enemies: 3, wounded: true }],
			[30, { ...F, depth: 1, enemies: 1 }],
			[36, { ...F, depth: 1 }, true],
		],
		seconds: 48,
		marks: [16, 30],
	},
};

const FILES = [
	{
		name: '01-calm-two-minutes',
		takes: [['village', 0, 132]],
		listen: [
			'The village, calm, nothing added: the whole arrangement once through and the first bars of the repeat.',
			'0:00 A, the theme as it is today. 0:40 B, the new theme. 1:20 A again, varied. 2:00 the repeat starts.',
			'Listen for: does it hold up for two minutes, does 0:40 feel like the same piece turning a corner, and is the join at 2:00 clean.',
		],
	},
	{
		name: '02-a-then-b',
		takes: [['village', ...cut(0)], ['village', ...cut(1)]],
		listen: [
			'0:00 the A theme. 0:42 the B theme, cut from the same render.',
			'B is lower, about half as busy, comes in after the beat, falls by step and leaves one bar empty; the picking under it thins to the thumb and an open fifth.',
			'Listen for: is B different enough, is it too bare, and does it have the patient, modal mood you asked for.',
		],
	},
	{
		name: '03-a-then-a-return',
		takes: [['village', ...cut(0)], ['village', ...cut(2)]],
		listen: [
			'0:00 the A theme. 0:42 its return (1:20 in the arrangement).',
			'For the first 20 s of the return the tune is an octave down and reduced to its outline after the motif, with the picking above it; the last 20 s are A as written.',
			'Listen for: is A still recognisable, and is the low first half a welcome change or too murky.',
		],
	},
	{
		name: '04-village-shallow-then-deep',
		takes: [['village', ...cut(0)], ['villageDeep1', 0, 40.1], ['villageDeep2', 0, 40.1]],
		listen: [
			'The same 40 s (the A theme in the village) three times: 0:00 as it is today, 0:42 with the second guitar, 1:23 with the second guitar and the high twelve-string.',
			'The second guitar plays one held note a bar under the tune, left of centre. The twelve-string answers high on the right in bars 2, 6, 10 and 14.',
			'In play the village only gets these from the fourth heir on (one level) or never (two); they are here to hear the lines against the full tune.',
			'Listen for: can you hear each addition, and do they sound like more players joining or like clutter.',
		],
	},
	{
		name: '05-forest-shallow-then-deep',
		takes: [['forest', 0, 40.1], ['forestDeep1', 0, 40.1], ['forestDeep2', 0, 40.1]],
		listen: [
			'The same 40 s in the forest three times: 0:00 the forest edge as it is today, 0:42 from the fourth door out (second guitar), 1:23 from the eighth door out (the high twelve-string too).',
			'This is where depth is heard in a first run: Bramble Path is the first room with the second guitar, the Thorn Maze the first with both.',
			'Listen for: is the change audible on entering a deeper room, and is the top level too busy over the forest arpeggio.',
		],
	},
	{
		name: '06-b-theme-shallow-then-deep',
		takes: [['village', ...cut(1)], ['villageDeep2', ...cut(1)]],
		listen: [
			'The B theme twice: 0:00 plain, 0:42 at the deepest level.',
			'Under A the second guitar sits below the tune; here the tune is low, so it sits above it.',
			'Listen for: does the upper line lift B or fight with it.',
		],
	},
	{
		name: '07-low-health-village',
		takes: [['hurtVillage', 0, 50]],
		listen: [
			'0:00 calm village. 0:10 the heir drops to their last heart. 0:32 healed.',
			'On the last heart a heartbeat comes in on a muted low string at the top of each bar, a high note hangs over the chords every other bar, and the tune and the picking step back.',
			'Listen for: is the change in clear without being a jolt, is the heartbeat tense or just annoying after 20 s, and does the tune come back naturally.',
		],
	},
	{
		name: '08-low-health-forest-fight',
		takes: [['hurtFight', 0, 48]],
		listen: [
			'0:00 forest, four doors out. 0:06 enemies. 0:16 the heir drops to their last heart mid-fight. 0:30 healed, one enemy left. 0:36 the room is cleared.',
			'Music only, no effects. The second guitar leaves while the heir is hurt and returns on the heal.',
			'Listen for: can the heartbeat be heard under the drums, and does it add urgency to the fight.',
		],
	},
];

await mkdir(outDir, { recursive: true });
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio', '--disable-audio-output'] });
const lines = [];
const say = (line = '') => {
	lines.push(line);
	console.log(line);
};

try {
	const page = await browser.newPage();
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?renderer=none`);

	// What a key costs to render, and what scheduling costs a frame.
	const cost = await page.evaluate(async () => {
		const { Music, scoreNotes } = await import('/src/systems/audio/music/index.ts');
		const { Mixer } = await import('/src/systems/audio/mixer.ts');
		const { DEFAULT_SETTINGS } = await import('/src/core/settings.ts');
		const { VOICES, STRING_RATE } = await import('/src/systems/audio/string-bank.ts');
		const { renderString, seededFor } = await import('/src/systems/audio/strings.ts');
		const { LOOP_BEATS, SCORE, STEMS, secondsPerBeat } = await import('/src/systems/audio/music/score.ts');
		const byVoice = {};
		let notes = 0;
		const t0 = performance.now();
		for (const [voice, hzs] of scoreNotes(0)) {
			byVoice[voice] = hzs.size;
			for (const hz of hzs) {
				renderString(hz, VOICES[voice], STRING_RATE, 0.8, seededFor(`${voice}:${hz}`));
				notes++;
			}
		}
		const renderMs = performance.now() - t0;
		// One loop at 60 frames a second with every stem sounding, after a pass that renders the notes.
		const seconds = LOOP_BEATS * secondsPerBeat();
		const ac = new OfflineAudioContext(2, 44100, 44100);
		let now = 0;
		Object.defineProperty(ac, 'currentTime', { get: () => now });
		const all = { area: 'forest', enemies: 2, guardian: false, mourning: false, depth: 2, wounded: true };
		const frames = [];
		let scheduled = 0;
		for (const pass of [0, 1]) {
			now = 0;
			const music = new Music(ac, new Mixer(ac, DEFAULT_SETTINGS), { key: () => 0, noise: () => 0.5 });
			music.setState(all, 0);
			for (; now < seconds; now += 1 / 60) {
				const t = performance.now();
				music.update(now);
				if (pass === 1) frames.push(performance.now() - t);
			}
			scheduled = music.notes;
			music.dispose();
		}
		frames.sort((a, b) => a - b);
		return {
			notes,
			byVoice,
			renderMs: Math.round(renderMs),
			events: STEMS.reduce((n, id) => n + SCORE[id].length, 0),
			loopSeconds: seconds,
			scheduled,
			frameMeanMs: +(frames.reduce((a, b) => a + b, 0) / frames.length).toFixed(4),
			frameP99Ms: +frames[Math.floor(frames.length * 0.99)].toFixed(3),
			frameMaxMs: +frames.at(-1).toFixed(3),
		};
	});
	const costLines = [
		'COST',
		`Guitar notes to render for one key: ${cost.notes} (${Object.entries(cost.byVoice).map(([v, n]) => `${v} ${n}`).join(', ')}), ${cost.renderMs} ms on one thread.`,
		`Score: ${cost.events} note events in a loop of ${cost.loopSeconds} s. Scheduling one loop with every stem sounding (${cost.scheduled} notes): mean ${cost.frameMeanMs} ms a frame, 99th percentile ${cost.frameP99Ms} ms, worst ${cost.frameMaxMs} ms.`,
		'',
	];
	if (costOnly) costLines.forEach((line) => say(line));

	if (!costOnly) {
		say('The score, first slice (#257): a listening pack. Stereo WAVs at the default volume settings, music only.');
		say('Times are minutes:seconds into each file. Takes in one file are 1.5 s of silence apart.');
		say();
		// Render each timeline once, keep it in the page, and measure it.
		const used = new Set(FILES.filter((f) => wanted(f.name)).flatMap((f) => f.takes.map((t) => t[0])));
		const measured = {};
		for (const id of used) {
			const { timeline, seconds, marks = [] } = RENDERS[id];
			measured[id] = await page.evaluate(
				async ({ id, timeline, seconds, marks }) => {
					const r = await import('/src/systems/audio/render.ts');
					const started = performance.now();
					const buf = await r.renderMusic(timeline, seconds);
					const ms = Math.round(performance.now() - started);
					(window.__renders ??= {})[id] = buf;
					const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -Infinity);
					const L = buf.getChannelData(0);
					const R = buf.getChannelData(1);
					const level = (from, to) => {
						let peak = 0;
						let sum = 0;
						let jump = 0;
						const a = Math.max(1, Math.round(from * buf.sampleRate));
						const b = Math.min(buf.length, Math.round(to * buf.sampleRate));
						for (let i = a; i < b; i++) {
							peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
							sum += L[i] * L[i] + R[i] * R[i];
							jump = Math.max(jump, Math.abs(L[i] - L[i - 1]), Math.abs(R[i] - R[i - 1]));
						}
						return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / (2 * (b - a)))), jump: +jump.toFixed(4) };
					};
					const sections = [];
					for (let s = 0; (s + 1) * 40 <= seconds; s++) sections.push(level(0.15 + s * 40, 0.15 + (s + 1) * 40));
					return { ms, whole: level(0, seconds), sections, marks: marks.map((at) => ({ at, before: level(at - 3, at), around: level(at - 0.05, at + 1), after: level(at + 3, at + 6) })) };
				},
				{ id, timeline, seconds, marks },
			);
		}

		for (const file of FILES) {
			if (!wanted(file.name)) continue;
			const wav = await page.evaluate(
				async ({ takes, gap }) => {
					const r = await import('/src/systems/audio/render.ts');
					const parts = takes.map(([id, from, to]) => {
						const src = window.__renders[id];
						const a = Math.round(from * src.sampleRate);
						const b = Math.min(src.length, Math.round(to * src.sampleRate));
						const out = new AudioBuffer({ numberOfChannels: 2, length: b - a, sampleRate: src.sampleRate });
						// A cut in the middle of the music gets a short fade either side, so the cut itself makes no click.
						const fadeIn = a === 0 ? 0 : Math.round(0.02 * src.sampleRate);
						const fadeOut = Math.round(0.4 * src.sampleRate);
						for (let c = 0; c < 2; c++) {
							const d = out.getChannelData(c);
							d.set(src.getChannelData(c).subarray(a, b));
							for (let i = 0; i < fadeIn; i++) d[i] *= i / fadeIn;
							for (let i = 0; i < fadeOut; i++) d[d.length - 1 - i] *= i / fadeOut;
						}
						return out;
					});
					const u8 = r.toWav(parts.length > 1 ? r.concat(parts, gap) : parts[0]);
					let s = '';
					for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
					return btoa(s);
				},
				{ takes: file.takes, gap: GAP },
			);
			await writeFile(`${outDir}/${file.name}.wav`, Buffer.from(wav, 'base64'));
			say(`${file.name}.wav`);
			for (const line of file.listen) say(`  ${line}`);
			const ids = [...new Set(file.takes.map((t) => t[0]))];
			say(`  Measured: ${ids.map((id) => `${id} peak ${measured[id].whole.peakDb} dBFS, RMS ${measured[id].whole.rmsDb} dB`).join('; ')}.`);
			say();
		}

		say('MEASURED');
		for (const id of used) {
			const m = measured[id];
			say(`${id}: ${RENDERS[id].seconds} s rendered in ${m.ms} ms. Peak ${m.whole.peakDb} dBFS, RMS ${m.whole.rmsDb} dB.`);
			if (m.sections.length > 1) say(`  By section: ${m.sections.map((s, i) => `${['A', 'B', "A'"][i]} RMS ${s.rmsDb} dB, peak ${s.peakDb} dBFS`).join('; ')}.`);
			for (const k of m.marks) {
				say(`  Change at ${k.at} s: RMS ${k.before.rmsDb} dB in the 3 s before, ${k.after.rmsDb} dB from 3 to 6 s after. Largest step between two samples in the second after it ${k.around.jump} (whole file ${m.whole.jump}).`);
			}
		}
		say();

		// The loop's length to the sample: with the players' scatter held still, the second pass lines up with the first at exactly one loop's lag.
		if (!only) {
			const loop = await page.evaluate(async () => {
				const { Music } = await import('/src/systems/audio/music/index.ts');
				const { Mixer } = await import('/src/systems/audio/mixer.ts');
				const { DEFAULT_SETTINGS } = await import('/src/core/settings.ts');
				const { LOOP_BEATS, secondsPerBeat } = await import('/src/systems/audio/music/score.ts');
				const rate = 44100;
				const seconds = LOOP_BEATS * secondsPerBeat();
				const total = 2 * seconds + 30;
				const ac = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
				const music = new Music(ac, new Mixer(ac, DEFAULT_SETTINGS), { key: () => 0, noise: () => 0.5 });
				for (let t = 0; t < total; t += 0.05) music.update(t);
				const buf = await ac.startRendering();
				const d = buf.getChannelData(0);
				const lagExact = Math.round(seconds * rate);
				// Ten seconds from each of the three sections of the second pass, against the first.
				const windows = [130, 170, 210].map((at) => {
					const a = Math.round(at * rate);
					const n = 10 * rate;
					const corrs = [];
					for (let off = -400; off <= 400; off++) {
						let xy = 0;
						let xx = 0;
						let yy = 0;
						for (let i = 0; i < n; i += 3) {
							const x = d[a + i];
							const y = d[a + i - lagExact + off];
							xy += x * y;
							xx += x * x;
							yy += y * y;
						}
						corrs.push(xy / Math.sqrt(xx * yy));
					}
					// The peak, and where it falls between samples (a parabola through it and its neighbours).
					const k = corrs.indexOf(Math.max(...corrs));
					const [l, m, r] = [corrs[k - 1], corrs[k], corrs[k + 1]];
					const frac = (0.5 * (l - r)) / (l - 2 * m + r);
					return { lag: +(lagExact - (k - 400) - frac).toFixed(2), corr: +m.toFixed(4) };
				});
				return { lagExact, windows };
			});
			say('LOOP');
			say(`One loop is ${loop.lagExact} samples at 44.1 kHz (120 s). Ten seconds from each section of the second pass line up best with the first at a lag of: ${loop.windows.map((w) => `${w.lag} samples (correlation ${w.corr})`).join(', ')}. The chorus drifts on its own slow clock, so two passes are never identical and the match is not 1.`);
			say();
		}
		costLines.forEach((line) => say(line));
		await writeFile(`${outDir}/index.txt`, `${lines.join('\n')}\n`);
		console.log(`wrote ${outDir}/index.txt`);
	}
} finally {
	await browser.close();
	await server.close();
}

/**
 * Build the shipped samples (#474) from the recordings in `samples/sources.ts`.
 * Needs ffmpeg and unzip on the PATH. Recordings are fetched once into
 * `.cache/audio-sources/` (not committed); the samples are written to
 * `src/systems/audio/samples/files/` as mono MP3s.
 *
 *   node scripts/run.mjs src/systems/audio/tools/build-samples.ts [--only hit-1,door]
 *
 * Each sample: its layers cut, trimmed of leading silence, pitched by
 * resampling and placed, then cut to its length with short fades, peaked at
 * -1 dBFS (or the recipe's `peak`) and encoded at 96 kbps (or the recipe's `kbps`).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { SAMPLES, SOURCES, type Layer, type SampleRecipe, type SourceId } from '../samples/sources';

const RATE = 44100;
const root = resolve(dirname(new URL(import.meta.url).pathname), '../../../..');
const cache = join(root, '.cache/audio-sources');
const outDir = join(root, 'src/systems/audio/samples/files');

function fetchTo(url: string, path: string): void {
	if (existsSync(path) && statSync(path).size > 0) return;
	console.log(`fetching ${url}`);
	execFileSync('curl', ['-sfL', '-A', 'a-new-adventure-sample-build', '-o', path, url]);
}

/** A recording, decoded once to mono 44.1 kHz floats. */
const decoded = new Map<SourceId, Float32Array>();
function recording(id: SourceId): Float32Array {
	const hit = decoded.get(id);
	if (hit) return hit;
	const src = SOURCES[id] as (typeof SOURCES)[SourceId] & { member?: string };
	let file = join(cache, `${id}${src.download.endsWith('.zip') ? '.zip' : src.download.slice(src.download.lastIndexOf('.'))}`);
	if (src.download.endsWith('.zip')) {
		const zip = join(cache, basename(src.download));
		fetchTo(src.download, zip);
		const member = join(cache, `${basename(zip, '.zip')}/${src.member}`);
		if (!existsSync(member)) execFileSync('unzip', ['-oq', zip, '-d', join(cache, basename(zip, '.zip'))]);
		file = member;
	} else {
		fetchTo(src.download, file);
	}
	const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
	const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
	decoded.set(id, data);
	return data;
}

/** The index where the sound starts: 12 ms before it first comes within 24 dB of its loudest. */
function soundStart(x: Float32Array): number {
	let peak = 0;
	for (const v of x) peak = Math.max(peak, Math.abs(v));
	const floor = peak * Math.pow(10, -24 / 20);
	const i = x.findIndex((v) => Math.abs(v) > floor);
	return Math.max(0, i - Math.round(0.012 * RATE));
}

function fade(x: Float32Array, inSec: number, outSec: number): void {
	const a = Math.min(x.length, Math.round(inSec * RATE));
	for (let i = 0; i < a; i++) x[i]! *= i / a;
	const b = Math.min(x.length, Math.round(outSec * RATE));
	for (let i = 0; i < b; i++) x[x.length - 1 - i]! *= i / b;
}

function layer(l: Layer): Float32Array {
	const rec = recording(l.source);
	const from = Math.round((l.start ?? 0) * RATE);
	let x = rec.subarray(from, l.length && !l.trim ? from + Math.round(l.length * RATE) : rec.length);
	if (l.trim) {
		x = x.subarray(soundStart(x.subarray(0, Math.round(1.5 * RATE))));
		if (l.length) x = x.subarray(0, Math.round(l.length * RATE));
	}
	const out = x.slice();
	if (l.length) fade(out, 0, 0.015);
	const rate = Math.pow(2, (l.semis ?? 0) / 12);
	if (rate === 1) return out;
	const n = Math.floor((out.length - 1) / rate);
	const res = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const p = i * rate;
		const j = Math.floor(p);
		res[i] = out[j]! + (out[j + 1]! - out[j]!) * (p - j);
	}
	return res;
}

/**
 * Take the sharpest `db` off the peaks (1.5 ms look-ahead, 40 ms release), so
 * a recording's spiky transients play as loud as the code-built cue without
 * pushing the game's limiter into clipping.
 */
function limit(x: Float32Array, db: number): void {
	let peak = 0;
	for (const v of x) peak = Math.max(peak, Math.abs(v));
	const ceiling = peak * Math.pow(10, -db / 20);
	const look = Math.round(0.0015 * RATE);
	const want = Float32Array.from(x, (v) => Math.min(1, ceiling / (Math.abs(v) || 1e-9)));
	const release = 1 - Math.exp(-1 / (0.04 * RATE));
	let g = 1;
	for (let i = 0; i < x.length; i++) {
		let target = 1;
		for (let j = i; j < Math.min(x.length, i + look); j++) target = Math.min(target, want[j]!);
		// Glide down within the look-ahead, so the peak arrives at the target, then rise back slowly.
		g += (target - g) * (target < g ? 0.2 : release);
		x[i]! *= g;
	}
}

function build(recipe: SampleRecipe): Float32Array {
	const mix = new Float32Array(Math.round(recipe.length * RATE));
	for (const l of recipe.layers) {
		const x = layer(l);
		const at = Math.round((l.at ?? 0) * RATE);
		const g = l.gain ?? 1;
		for (let i = 0; i < x.length && at + i < mix.length; i++) mix[at + i]! += x[i]! * g;
	}
	fade(mix, 0.002, recipe.fade ?? Math.min(0.06, recipe.length / 4));
	if ((recipe.limit ?? 6) > 0) limit(mix, recipe.limit ?? 6);
	let peak = 0;
	for (const v of mix) peak = Math.max(peak, Math.abs(v));
	const g = Math.pow(10, (recipe.peak ?? -1) / 20) / (peak || 1);
	for (let i = 0; i < mix.length; i++) mix[i]! *= g;
	return mix;
}

export function main(args: string[]): number {
	const at = args.indexOf('--only');
	const only = at >= 0 ? args[at + 1]!.split(',') : null;
	mkdirSync(cache, { recursive: true });
	mkdirSync(outDir, { recursive: true });
	let total = 0;
	for (const [id, recipe] of Object.entries(SAMPLES) as [string, SampleRecipe][]) {
		if (only && !only.includes(id)) continue;
		const pcm = build(recipe);
		const out = join(outDir, `${id}.mp3`);
		execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', `${recipe.kbps ?? 96}k`, out], {
			input: Buffer.from(pcm.buffer),
		});
		const size = readFileSync(out).length;
		total += size;
		console.log(`${id.padEnd(12)} ${recipe.length.toFixed(2)} s  ${(size / 1024).toFixed(1)} KB`);
	}
	console.log(`total ${(total / 1024).toFixed(1)} KB`);
	writeFileSync(join(cache, 'last-build.txt'), new Date().toISOString());
	return 0;
}

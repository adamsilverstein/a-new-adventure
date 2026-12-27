/**
 * Split the browser tests over CI's shards by time, not by count.
 *
 *   npm run shards                 check that every test runs in exactly one shard
 *   npm run shards -- refresh [n]  work the weights out again from the last n green runs on main (5), then check
 *
 * Playwright gives each shard the same number of tests, in file order, and the slow files stand together. Its
 * undocumented PWTEST_SHARD_WEIGHTS changes how many tests each gets. The weights live in ci.yml, one a shard: how many
 * tests it had when they were worked out. New tests move the borders a little, so refresh when one shard gets slow.
 * `refresh` reads the runs' logs with the `gh` command. Run through scripts/run.mjs.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const WORKFLOW = '.github/workflows/ci.yml';
const WEIGHTS = /(PWTEST_SHARD_WEIGHTS: ')([\d:]+)(')/;

export interface Listed {
	/** `[project] file › describe › title`: a line number would change with every edit above it. */
	key: string;
	/** Skipped before it starts, which Playwright leaves out of its counts. */
	skipped: boolean;
}

interface Suite {
	title: string;
	suites?: Suite[];
	specs?: { title: string; file: string; tests: { projectName: string; expectedStatus: string }[] }[];
}

/** Playwright's JSON list as one row a test, in the order it runs them. */
export function listed(report: { suites: Suite[] }): Listed[] {
	const out: Listed[] = [];
	const walk = (suite: Suite, above: string[]) => {
		for (const spec of suite.specs ?? []) for (const t of spec.tests) out.push({ key: `[${t.projectName}] ${[spec.file, ...above, spec.title].join(' › ')}`, skipped: t.expectedStatus === 'skipped' });
		for (const inner of suite.suites ?? []) walk(inner, [...above, inner.title]);
	};
	for (const file of report.suites) walk(file, []);
	return out;
}

const UNIT: Record<string, number> = { ms: 0.001, s: 1, m: 60 };

/** Seconds each test took in a run's log, its retries counted in. */
export function timesIn(log: string): Map<string, number> {
	const times = new Map<string, number>();
	// eslint-disable-next-line no-control-regex
	for (const line of log.replace(/\x1b\[[\d;]*m/g, '').split('\n')) {
		const m = /[✓✘]\s+\d+ (\[[\w-]+\]) › e2e\/(\S+?):\d+:\d+ › (.+?)(?: \(retry #\d+\))? \(([\d.]+)(ms|s|m)\)\s*$/.exec(line);
		if (!m) continue;
		const key = `${m[1]} ${m[2]} › ${m[3]}`;
		times.set(key, (times.get(key) ?? 0) + Number(m[4]) * UNIT[m[5]!]!);
	}
	return times;
}

const median = (of: readonly number[]): number => [...of].sort((a, b) => a - b)[Math.floor(of.length / 2)] ?? 0;

/** The middle of what each test took over several runs, as CI's machines differ by nearly twice. A test no run knows counts as a middling one. */
export function secondsFor(tests: readonly Listed[], runs: readonly ReadonlyMap<string, number>[]): number[] {
	const known = tests.map((t) => (t.skipped ? [0] : runs.flatMap((r) => r.get(t.key) ?? [])));
	const usual = median(known.filter((k, i) => k.length > 0 && !tests[i]!.skipped).map(median));
	return known.map((k) => (k.length ? median(k) : usual));
}

/** How many tests in a row each of `shards` takes so that the slowest is as quick as it can be. */
export function split(seconds: readonly number[], shards: number): number[] {
	/** Fill each shard up to `most`, but leave one test for each that is still to come. */
	const fill = (most: number): number[] | null => {
		const sizes: number[] = [];
		let at = 0;
		for (let s = 0; s < shards; s++) {
			const last = seconds.length - (shards - 1 - s);
			const from = at;
			for (let sum = 0; at < last && (at === from || sum + seconds[at]! <= most); at++) sum += seconds[at]!;
			sizes.push(at - from);
		}
		return at === seconds.length ? sizes : null;
	};
	let low = Math.max(...seconds);
	let high = seconds.reduce((a, b) => a + b, 0);
	while (high - low > 0.05) {
		const mid = (low + high) / 2;
		if (fill(mid)) high = mid;
		else low = mid;
	}
	return fill(high)!;
}

/** What is wrong with the shards against the whole list: tests in none of them, or in more than one. */
export function problems(all: readonly Listed[], shards: readonly (readonly Listed[])[]): string[] {
	const seen = new Map<string, number>();
	for (const { key } of shards.flat()) seen.set(key, (seen.get(key) ?? 0) + 1);
	const out: string[] = [];
	for (const { key } of all) {
		const n = seen.get(key) ?? 0;
		if (n !== 1) out.push(n === 0 ? `in no shard: ${key}` : `in ${n} shards: ${key}`);
		seen.delete(key);
	}
	return [...out, ...[...seen.keys()].map((key) => `not in the whole list: ${key}`)];
}

function list(weights: string | null, shard?: string): Listed[] {
	const { PWTEST_SHARD_WEIGHTS: _, ...env } = process.env;
	const args = ['playwright', 'test', '--list', '--reporter=json', ...(shard ? [`--shard=${shard}`] : [])];
	return listed(JSON.parse(execFileSync('npx', args, { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...env, CI: 'true', ...(weights ? { PWTEST_SHARD_WEIGHTS: weights } : {}) } })) as { suites: Suite[] });
}

const gh = (...args: string[]): string => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

export function main(args: string[]): number {
	const refresh = args[0] === 'refresh';
	const workflow = readFileSync(WORKFLOW, 'utf8');
	let weights = WEIGHTS.exec(workflow)?.[2];
	if (!weights) throw new Error(`no PWTEST_SHARD_WEIGHTS in ${WORKFLOW}`);
	const shards = weights.split(':').length;
	if (!workflow.includes(`matrix.shard }}/${shards}`)) throw new Error(`${WORKFLOW} has ${shards} weights and another number of shards`);
	const parts = (by: string | null) => Array.from({ length: shards }, (_, i) => list(by, `${i + 1}/${shards}`));

	let seconds: Map<string, number> | null = null;
	if (refresh) {
		const runs = JSON.parse(gh('run', 'list', '--workflow', 'ci.yml', '--branch', 'main', '--status', 'success', '--limit', args[1] ?? '5', '--json', 'databaseId')) as { databaseId: number }[];
		if (!runs.length) throw new Error('no green run on main to read');
		const times = runs.map((r) => timesIn(gh('run', 'view', String(r.databaseId), '--log')));
		// In shard order, which is the order the weights cut up.
		const tests = parts(null).flat();
		const took = secondsFor(tests, times);
		seconds = new Map(tests.map((t, i) => [t.key, took[i]!]));
		const active = tests.filter((t) => !t.skipped);
		weights = split(active.map((t) => seconds!.get(t.key)!), shards).join(':');
		writeFileSync(WORKFLOW, workflow.replace(WEIGHTS, `$1${weights}$3`));
		console.log(`${runs.length} runs, ${tests.length - tests.filter((t) => times.some((r) => r.has(t.key)) || t.skipped).length} tests without a time`);
		const even = parts(null).map((p) => p.reduce((a, t) => a + seconds!.get(t.key)!, 0));
		console.log(`test seconds a shard, by count: ${even.map(Math.round).join(' ')}`);
	}

	const all = list(null);
	const divided = parts(weights);
	const sizes = divided.map((p) => p.filter((t) => !t.skipped).length);
	if (seconds) console.log(`test seconds a shard, by time:  ${divided.map((p) => Math.round(p.reduce((a, t) => a + seconds!.get(t.key)!, 0))).join(' ')}`);
	console.log(`weights ${weights}\ntests   ${sizes.join(':')}, ${all.length} with the skipped ones`);
	// The tests still all run, only by count again, so CI goes on.
	if (new Set(weights.split(':')).size > 1 && Math.max(...sizes) - Math.min(...sizes) <= 1) console.log('::warning::Playwright no longer reads PWTEST_SHARD_WEIGHTS: the shards are even by count, and the slowest takes longer');
	const wrong = problems(all, divided);
	for (const w of wrong) console.log(`::error::${w}`);
	return wrong.length ? 1 : 0;
}

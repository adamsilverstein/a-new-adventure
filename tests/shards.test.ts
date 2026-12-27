import { describe, expect, it } from 'vitest';
import { listed, problems, secondsFor, split, timesIn } from '../scripts/shards';

const test = (key: string, skipped = false) => ({ key, skipped });

describe('CI shards', () => {
	it('knows a test by the same name in the list and in a log', () => {
		const spec = (title: string, expectedStatus = 'passed') => ({ title, file: 'phone/turn.spec.ts', tests: [{ projectName: 'phone', expectedStatus }] });
		const rows = listed({ suites: [{ title: 'phone/turn.spec.ts', specs: [spec('turns')], suites: [{ title: 'upright', specs: [spec('waits (long)', 'skipped')] }] }] });
		expect(rows).toEqual([test('[phone] phone/turn.spec.ts › turns'), test('[phone] phone/turn.spec.ts › upright › waits (long)', true)]);
		const log = [
			'e2e (1)\tRun\t2026-01-01T00:00:00Z   \x1b[32m✓\x1b[39m   1 [phone] › e2e/phone/turn.spec.ts:3:1 › turns \x1b[2m(430ms)\x1b[22m',
			'e2e (1)\tRun\t2026-01-01T00:00:00Z   ✘   2 [phone] › e2e/phone/turn.spec.ts:9:2 › upright › waits (long) (1.5m)',
			'e2e (1)\tRun\t2026-01-01T00:00:00Z   ✓   3 [phone] › e2e/phone/turn.spec.ts:9:2 › upright › waits (long) (retry #1) (10.0s)',
			'check\tRun\t2026-01-01T00:00:00Z  ✓ src/a.test.ts (45 tests) 37ms',
		].join('\n');
		expect([...timesIn(log)]).toEqual([
			[rows[0]!.key, 0.43],
			[rows[1]!.key, 100],
		]);
	});

	it('takes the middle of several runs, and a middling time for a new test', () => {
		const runs = [
			[4, 10],
			[5, 11],
			[50, 12],
		].map(([a, b]) => new Map([['a', a!], ['b', b!]]));
		expect(secondsFor([test('a'), test('b'), test('new'), test('off', true)], runs)).toEqual([5, 11, 11, 0]);
	});

	it('keeps the slowest shard as quick as it can be, and none empty', () => {
		expect(split([10, 10, 10, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 4)).toEqual([1, 1, 1, 10]);
		expect(split([1, 1, 1, 90], 4)).toEqual([1, 1, 1, 1]);
		expect(split([90, 1, 1, 1], 3).reduce((a, b) => a + b, 0)).toBe(4);
	});

	it('names a test that runs nowhere or twice', () => {
		const [a, b, c] = [test('a'), test('b'), test('c')];
		expect(problems([a, b, c], [[a], [b, c]])).toEqual([]);
		expect(problems([a, b], [[a], [a, c]])).toEqual(['in 2 shards: a', 'in no shard: b', 'not in the whole list: c']);
	});
});

import { describe, expect, it } from 'vitest';
import { Rng } from './rng';

describe('Rng', () => {
	it('is deterministic per seed and forks independent streams', () => {
		const a = new Rng(42);
		const b = new Rng(42);
		expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
		expect(new Rng(42).fork('loot').next()).not.toBe(new Rng(42).fork('enemies').next());
		const r = new Rng(1);
		for (let i = 0; i < 100; i++) {
			const n = r.int(1, 3);
			expect(n >= 1 && n <= 3).toBe(true);
		}
	});
});

import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { matches, pick, ready, validateStorylets, type Storylet } from './storylets';

const s = (id: string, when: Storylet['when'], extra: Partial<Storylet> = {}): Storylet => ({ id, channel: 'chronicle', when, line: `line.${id}`, ...extra });
const rng = () => new Rng(7);

describe('conditions', () => {
	it('treats a bare value as equality', () => {
		expect(matches('died', 'died')).toBe(true);
		expect(matches('died', 'banked')).toBe(false);
		expect(matches(2, undefined)).toBe(false);
	});

	it('supports ranges, sets and presence', () => {
		expect(matches({ gte: 2, lt: 4 }, 3)).toBe(true);
		expect(matches({ gte: 2, lt: 4 }, 4)).toBe(false);
		expect(matches({ gt: 0 }, 'three')).toBe(false);
		expect(matches({ in: ['a', 'b'] }, 'b')).toBe(true);
		expect(matches({ ne: 'base' }, 'flooded')).toBe(true);
		expect(matches({ exists: false }, undefined)).toBe(true);
		expect(matches({ exists: true }, undefined)).toBe(false);
	});
});

describe('pick', () => {
	it('fires the most specific matching storylet', () => {
		const lines = [s('any', {}), s('died', { lastCause: 'died' }), s('died-forest', { lastCause: 'died', lastArea: 'forest' }), s('banked', { lastCause: 'banked' })];
		expect(pick(lines, 'chronicle', { lastCause: 'died', lastArea: 'forest' }, {}, 2, rng())?.id).toBe('died-forest');
		expect(pick(lines, 'chronicle', { lastCause: 'died', lastArea: 'village' }, {}, 2, rng())?.id).toBe('died');
		expect(pick(lines, 'chronicle', {}, {}, 2, rng())?.id).toBe('any');
	});

	it('only picks from the asked channel', () => {
		expect(pick([s('a', {})], 'bark', {}, {}, 1, rng())).toBeNull();
	});

	it('holds a once storylet back after it fired, and the next best takes over', () => {
		const lines = [s('first', { generation: 1 }, { once: true }), s('fallback', {})];
		expect(pick(lines, 'chronicle', { generation: 1 }, {}, 1, rng())?.id).toBe('first');
		expect(pick(lines, 'chronicle', { generation: 1 }, { first: { count: 1, lastGeneration: 1 } }, 1, rng())?.id).toBe('fallback');
	});

	it('waits out a cooldown in generations', () => {
		const line = s('mercy', {}, { cooldown: 2 });
		const fired = { mercy: { count: 1, lastGeneration: 3 } };
		expect(ready(line, fired, 3)).toBe(false);
		expect(ready(line, fired, 4)).toBe(false);
		expect(ready(line, fired, 5)).toBe(true);
		expect(ready(s('again', {}), { again: { count: 4, lastGeneration: 3 } }, 3)).toBe(true);
	});

	it('breaks ties with the seeded rng, the same way every time', () => {
		const lines = ['a', 'b', 'c', 'd'].map((id) => s(id, { lastCause: 'died' }));
		const draw = (seed: number) => pick(lines, 'chronicle', { lastCause: 'died' }, {}, 2, new Rng(seed))?.id;
		const picks = Array.from({ length: 40 }, (_, seed) => draw(seed));
		expect(Array.from({ length: 40 }, (_, seed) => draw(seed))).toEqual(picks);
		// Every tied line gets a turn across seeds.
		expect(new Set(picks)).toEqual(new Set(['a', 'b', 'c', 'd']));
	});

	it('skips storylets that cannot be said, so the next best fires', () => {
		const lines = [s('named', { lastCause: 'died' }), s('general', {})];
		expect(pick(lines, 'chronicle', { lastCause: 'died' }, {}, 2, rng(), (x) => x.id !== 'named')?.id).toBe('general');
	});

	it('weights tied storylets', () => {
		const lines = [s('common', {}, { weight: 9 }), s('rare', {})];
		const picks = Array.from({ length: 200 }, (_, seed) => pick(lines, 'chronicle', {}, {}, 1, new Rng(seed))?.id);
		const rare = picks.filter((id) => id === 'rare').length;
		expect(rare).toBeGreaterThan(5);
		expect(rare).toBeLessThan(45);
	});
});

describe('validateStorylets', () => {
	it('reports duplicate ids, missing text and bad numbers', () => {
		const problems = validateStorylets([s('a', {}), s('a', {}, { weight: 0 }), s('b', {}, { speaker: 'npc.x', cooldown: -1 })], { 'line.a': 'Hi' });
		expect(problems).toEqual([
			'a: duplicate id',
			'a: weight must be positive',
			'b: no text for line line.b',
			'b: no text for speaker npc.x',
			'b: cooldown must not be negative',
		]);
	});
});

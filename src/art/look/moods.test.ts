import { type Color } from 'three';
import { describe, expect, it } from 'vitest';
import { blendMood, type Mood, moodFor } from './moods';

const light = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** Red over blue in full sun: above 1 is warm. */
const warmth = (m: Mood): number => m.ramp[4]!.r / m.ramp[4]!.b;

describe('moods (#573)', () => {
	const way: [string, Mood][] = [
		['village', moodFor('village', 0)],
		['forest edge', moodFor('forest', 0.15)],
		['deep forest', moodFor('forest', 0.5)],
		['river', moodFor('river', 0.78)],
		['bridge', moodFor('river', 0.95)],
	];

	it('fades in colour with every region further from the village', () => {
		for (let i = 1; i < way.length; i++) expect(way[i]![1].saturation, way[i]![0]).toBeLessThan(way[i - 1]![1].saturation);
	});

	it('is warm at home and cold at the river', () => {
		expect(warmth(way[0]![1])).toBeGreaterThan(1.3);
		expect(warmth(way[3]![1])).toBeLessThan(1.1);
	});

	it('is darkest at the bridge', () => {
		const sun = way.map(([, m]) => light(m.ramp[3]!));
		expect(Math.min(...sun)).toBe(sun[sun.length - 1]);
	});

	it('gives every ramp a brighter light at each step', () => {
		for (const [name, m] of way) for (let i = 1; i < 5; i++) expect(light(m.ramp[i]!), `${name} ${i}`).toBeGreaterThan(light(m.ramp[i - 1]!));
	});

	it('blends without changing either end', () => {
		const [a, b] = [way[0]![1], way[4]![1]];
		const before = JSON.stringify([a, b]);
		const half = blendMood(a, b, 0.5);
		expect(half.contrast).toBeCloseTo((a.contrast + b.contrast) / 2);
		expect(JSON.stringify([a, b])).toBe(before);
	});
});

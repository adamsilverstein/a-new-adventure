import { describe, expect, it } from 'vitest';
import { hourFor, HOURS, isHour, underHour } from './hours';
import { type Mood, moodFor } from './moods';

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 3);
const life = (seed: number, heirs: number) => Array.from({ length: heirs }, (_, i) => hourFor(seed, i + 1));
const light = (m: Mood) => m.ramp.map((c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);

describe('an heir\'s hour (#804)', () => {
	it('gives the first heir of every family today\'s look', () => {
		for (const seed of SEEDS) expect(hourFor(seed, 1)).toBe('day');
	});

	it('goes through all of them before one comes back, and never has one twice running', () => {
		for (const seed of SEEDS) {
			const hours = life(seed, 25);
			for (let i = 0; i < 25; i += 5) expect(new Set(hours.slice(i, i + 5)).size, `${seed} ${i}`).toBe(5);
			hours.forEach((h, i) => expect(h, `${seed} ${i}`).not.toBe(hours[i - 1]));
		}
	});

	it('is the same each time it is asked, and differs from family to family', () => {
		expect(life(42, 12)).toEqual(life(42, 12));
		expect(new Set(SEEDS.map((s) => life(s, 5).join())).size).toBeGreaterThan(15);
	});

	it('knows its own names only', () => {
		expect(isHour('rain')).toBe(true);
		for (const name of ['snow', '', null, undefined]) expect(isHour(name)).toBe(false);
	});

	it('leaves a room\'s mood alone by day and at no lean', () => {
		const mood = moodFor('forest', 0.3);
		expect(light(underHour(mood, HOURS.day))).toEqual(light(mood));
		expect(light(underHour(mood, HOURS.moon, 0))).toEqual(light(mood));
	});

	it('never dims the shade, where enemies are hardest to see', () => {
		for (const [place, far] of [['village', 0], ['forest', 0.15], ['forest', 0.5], ['river', 0.8], ['river', 0.94]] as const) {
			const mood = moodFor(place, far);
			for (const [name, hour] of Object.entries(HOURS)) {
				const now = light(underHour(mood, hour));
				light(mood).slice(0, 3).forEach((was, i) => expect(now[i]!, `${name} ${place} ${i}`).toBeGreaterThan(was * 0.95));
			}
		}
	});
});

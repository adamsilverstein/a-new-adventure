import { describe, expect, it } from 'vitest';
import { ICONS, pixelIcon } from './icons';

describe('pixel icons', () => {
	it('are true rectangles, so every row lines up', () => {
		for (const [name, chart] of Object.entries(ICONS)) expect(new Set(chart.map((row) => row.length)).size, name).toBe(1);
	});

	it('cut half a heart on a pixel, with as much on either side', () => {
		const half = ICONS.heart[0]!.length / 2;
		expect(Number.isInteger(half)).toBe(true);
		const drawn = (from: number, to: number) => ICONS.heart.reduce((sum, row) => sum + [...row.slice(from, to)].filter((c) => c !== '.').length, 0);
		expect(drawn(0, half)).toBe(drawn(half, half * 2));
	});

	it('breaks the spent heart\'s edge on every side, so a part container reads as dashed', () => {
		const edge = (rows: readonly string[]) => new Set(rows.join('').replace(/[.d]/g, ''));
		expect(edge(ICONS.heartEmpty.slice(0, 1)).size).toBe(2);
		expect(edge(ICONS.heartEmpty.slice(5)).size).toBe(2);
	});

	it('joins runs, and lets CSS recolour each thread', () => {
		const svg = pixelIcon(['kk.', 'kGG'], 'x');
		expect(svg).toContain('viewBox="0 0 3 2"');
		expect(svg).toContain('d="M0 0h2v1h-2zM0 1h1v1h-1z"');
		expect(svg).toContain('var(--i-G,#ffcc55)');
	});
});

import type { Scuff } from '@core/kingdom';
import { describe, expect, it } from 'vitest';
import { addScuff, hash01, ScuffLayer, scuffOpacity } from './scuffs';

const scuff = (x: number, generation = 1): Scuff => ({ x, z: 0, r: 0.5, kind: 'scuff', generation });

describe('scuffs', () => {
	it('keeps the newest marks within the cap', () => {
		const list: Scuff[] = [];
		for (let i = 0; i < 35; i++) addScuff(list, scuff(i), 30);
		expect(list).toHaveLength(30);
		expect(list[0]!.x).toBe(5);
		expect(list.at(-1)!.x).toBe(34);
	});

	it('fades older generations but never to nothing', () => {
		expect(scuffOpacity('scorch', 0)).toBeGreaterThan(scuffOpacity('scorch', 2));
		expect(scuffOpacity('scorch', 50)).toBeGreaterThan(0.2);
	});

	it('hashes positions stably', () => {
		expect(hash01(1.5, -2)).toBe(hash01(1.5, -2));
		expect(hash01(1.5, -2)).toBeGreaterThanOrEqual(0);
		expect(hash01(1.5, -2)).toBeLessThan(1);
	});

	it('draws one decal per mark and rebuilds from a list', () => {
		const layer = new ScuffLayer();
		layer.rebuild([scuff(0), { ...scuff(1), kind: 'crack', r: 1.2 }, { ...scuff(2), kind: 'scorch' }], 2);
		expect(layer.count).toBe(3);
		layer.rebuild([], 2);
		expect(layer.count).toBe(0);
		layer.dispose();
	});
});

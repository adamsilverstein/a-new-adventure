import { describe, expect, it } from 'vitest';
import { fallWay, FALLEN_LENGTH } from './fall-way';

const north = { x: 0, z: -1 };
const clear = () => FALLEN_LENGTH;

describe('the way a dying heir drops (#637)', () => {
	it('is the way they face, with nothing there', () => {
		expect(fallWay(north, clear, [])).toEqual(north);
	});

	it('turns along a wall instead of into it', () => {
		const way = fallWay(north, (w) => (w.z < -0.1 ? 0.5 / -w.z : FALLEN_LENGTH), []);
		expect(way.z).toBeGreaterThan(-0.1);
		expect(Math.abs(way.x)).toBeCloseTo(1);
	});

	it('turns away from whoever stands in front', () => {
		const foe = { x: 0, z: -1.2, radius: 0.9 };
		const way = fallWay(north, clear, [foe]);
		expect(way.z).toBeGreaterThan(-0.1);
	});

	it('would sooner lie by a foe than in a wall', () => {
		const ring = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: Math.sin((i * Math.PI) / 4) * 1.4, z: Math.cos((i * Math.PI) / 4) * 1.4, radius: 0.6 }));
		expect(fallWay(north, (w) => (w.z < 0 ? 0.4 : FALLEN_LENGTH), ring).z).toBeGreaterThanOrEqual(-1e-9);
	});
});

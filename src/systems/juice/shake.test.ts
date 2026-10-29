import { describe, expect, it } from 'vitest';
import { Shake } from './shake';

const mag = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

describe('Shake', () => {
	it('is still with no trauma', () => {
		const s = new Shake(0.35);
		expect(mag(s.update(1 / 60, 1))).toBe(0);
	});

	it('caps trauma at 1 and decays to rest', () => {
		const s = new Shake(0.35);
		s.add(0.8);
		s.add(0.8);
		expect(s.trauma).toBe(1);
		for (let i = 0; i < 60; i++) s.update(1 / 60, 1);
		expect(s.trauma).toBe(0);
		expect(mag(s.offset)).toBe(0);
	});

	it('never exceeds the max offset and scales with the multiplier', () => {
		const s = new Shake(0.35);
		let peak = 0;
		for (let i = 0; i < 30; i++) {
			s.add(1);
			peak = Math.max(peak, Math.abs(s.update(1 / 60, 1).x));
		}
		expect(peak).toBeGreaterThan(0.05);
		expect(peak).toBeLessThanOrEqual(0.35);
		s.add(1);
		expect(mag(s.update(1 / 60, 0))).toBe(0);
	});

	it('holds trauma for the requested duration before decaying', () => {
		const s = new Shake(0.35);
		s.add(0.5, 0.2);
		for (let i = 0; i < 6; i++) s.update(1 / 60, 1);
		expect(s.trauma).toBe(0.5);
		for (let i = 0; i < 30; i++) s.update(1 / 60, 1);
		expect(s.trauma).toBeLessThan(0.5);
	});
});

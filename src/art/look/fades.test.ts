import { describe, expect, it } from 'vitest';
import { Fades } from './fades';

const run = (f: Fades, seconds: number, dt = 1 / 60) => {
	for (let t = 0; t < seconds; t += dt) f.step(dt);
};

describe('Fades (#668)', () => {
	it('takes about a second to let the shafts go, and to bring them back', () => {
		const f = new Fades();
		f.set('glow', true, false);
		run(f, 0.5);
		expect(f.shown.shade).toBeGreaterThan(0.4);
		expect(f.shown.shade).toBeLessThan(0.6);
		run(f, 0.6);
		expect(f.shown).toEqual({ shade: 0, bloom: 1, haze: 1, shadow: 1 });
		f.set('full', true, false);
		run(f, 0.5);
		expect(f.shown.shade).toBeCloseTo(0.5, 1);
	});

	it('turns round where it is when the step changes back half way', () => {
		const f = new Fades();
		f.set('glow', true, false);
		run(f, 0.5);
		const half = f.shown.shade;
		f.set('full', true, false);
		f.step(1 / 60);
		expect(f.shown.shade).toBeGreaterThan(half);
		expect(f.shown.shade).toBeLessThan(half + 0.05);
	});

	it('draws the step above the last until mist and shadows have gone', () => {
		const f = new Fades();
		f.set('off', false, false);
		expect(f.level).toBe('plain');
		run(f, 1.1);
		expect(f.level).toBe('off');
		expect(f.shown).toEqual({ shade: 0, bloom: 0, haze: 0, shadow: 0 });
		f.set('plain', true, false);
		expect(f.level).toBe('plain');
		expect(f.shown.haze).toBe(0);
	});

	it('is there at once when asked, and a long frame is no jump', () => {
		const f = new Fades();
		f.set('off', false, true);
		expect(f.level).toBe('off');
		f.set('full', true, false);
		f.step(3);
		expect(f.shown.shade).toBeCloseTo(0.1);
	});
});

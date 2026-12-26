import { describe, expect, it } from 'vitest';
import { DESKTOP_TUNING, PHONE_TUNING, QUALITY_LEVELS, QualityGovernor, type QualityTuning } from './quality';

/** Small numbers so a test runs a handful of windows, with the phone's thresholds. */
const TUNING: QualityTuning = { ...PHONE_TUNING, window: 10, settle: 2, warmup: 0, upFrames: 20, probeFrames: 40 };

/** Feed `n` frames of `ms`; returns how many changed the level. */
function run(g: QualityGovernor, ms: number, n: number): number {
	let changes = 0;
	for (let i = 0; i < n; i++) if (g.frame(ms)) changes++;
	return changes;
}

/** Slow frames until the governor steps once, as a slow patch that ends when quality drops. */
function slowPatch(g: QualityGovernor): void {
	for (let i = 0; i < 1000; i++) if (g.frame(33)) return;
	throw new Error('never stepped down');
}

describe('QualityGovernor (#460)', () => {
	it('holds full quality while frames are on time', () => {
		const g = new QualityGovernor(3, TUNING, true);
		expect(run(g, 16.7, 500)).toBe(0);
		expect(g.snapshot()).toMatchObject({ level: 0, pixelRatio: 2, shadows: true });
	});

	it('steps down one rung per full window of long frames: pixels and screen passes in turn, then shadows off', () => {
		const g = new QualityGovernor(3, TUNING, true);
		const seen: [number, string, boolean][] = [];
		for (let i = 0; i < 200; i++) if (g.frame(33)) seen.push([g.pixelRatio(), g.current.air, g.current.shadows]);
		expect(seen).toEqual([
			[1.5, 'full', true],
			[1.5, 'glow', true],
			[1, 'glow', true],
			[1, 'plain', true],
			[1, 'plain', false],
		]);
		// The window refills after each step (settle, then a full window): never two steps in one window.
		expect(g.level).toBe(QUALITY_LEVELS.length - 1);
	});

	it('needs a full window before it decides, and ignores a lone hitch', () => {
		const g = new QualityGovernor(2, TUNING, true);
		expect(run(g, 40, TUNING.window - 1)).toBe(0);
		const h = new QualityGovernor(2, TUNING, true);
		// Two slow frames in ten: under the 75th percentile, so not running long.
		for (let i = 0; i < 100; i++) expect(h.frame(i % 5 === 0 ? 50 : 16.7)).toBe(false);
	});

	it('ignores the frames of the boot, while the first room builds', () => {
		const g = new QualityGovernor(2, { ...TUNING, warmup: 30 }, true);
		expect(run(g, 80, 30)).toBe(0);
		expect(run(g, 33, TUNING.window)).toBe(1);
	});

	it('drops frames a hidden page or a long hitch leaves, so they never count as slow', () => {
		const g = new QualityGovernor(2, TUNING, true);
		expect(run(g, 250, 100)).toBe(0);
		expect(g.snapshot().frameMs).toBeNull();
	});

	it('skips rungs that change nothing on this screen', () => {
		// A pixel ratio of 1 already: the first step is the atmosphere's dearest pass.
		const g = new QualityGovernor(1, TUNING, true);
		expect(run(g, 33, 12)).toBe(1);
		expect(g.snapshot()).toMatchObject({ level: 2, pixelRatio: 1, air: 'glow', shadows: true });
		expect(run(g, 33, 12)).toBe(1);
		expect(g.snapshot()).toMatchObject({ level: 4, pixelRatio: 1, air: 'plain', shadows: true });
		// A 1.5 screen skips the rung that only takes it from 2.
		const h = new QualityGovernor(1.5, TUNING, true);
		run(h, 33, 12);
		expect(h.snapshot()).toMatchObject({ level: 2, pixelRatio: 1.5, air: 'glow', shadows: true });
	});

	it('steps back up only after a long run of frames on time', () => {
		const g = new QualityGovernor(2, TUNING, true);
		slowPatch(g);
		expect(g.level).toBe(1);
		// A window's worth of good frames is not enough.
		expect(run(g, 16.7, TUNING.settle + TUNING.window + 5)).toBe(0);
		expect(run(g, 16.7, TUNING.upFrames)).toBe(1);
		expect(g.level).toBe(0);
	});

	it('does not flap: a level that fails again soon after stepping back up is not tried a third time', () => {
		const g = new QualityGovernor(2, TUNING, true);
		slowPatch(g);
		run(g, 16.7, 60);
		expect(g.level).toBe(0);
		// Slow again straight away: back down, and level 0 is now off the table.
		slowPatch(g);
		expect(g.snapshot()).toMatchObject({ level: 1, ceiling: 1 });
		expect(run(g, 16.7, 1000)).toBe(0);
		expect(g.level).toBe(1);
	});

	it('may still step back up after a slow patch long after the last step up', () => {
		const g = new QualityGovernor(2, TUNING, true);
		slowPatch(g);
		run(g, 16.7, 60);
		expect(g.level).toBe(0);
		// Well past the probe: a fresh slow patch, not the step up failing.
		run(g, 16.7, TUNING.probeFrames + 1);
		slowPatch(g);
		expect(g.snapshot()).toMatchObject({ level: 1, ceiling: 0 });
	});

	it('never steps down a desktop at 30 fps, only when frames are really long', () => {
		const g = new QualityGovernor(2, { ...DESKTOP_TUNING, window: 10, settle: 2, warmup: 0 }, false);
		expect(run(g, 33.3, 500)).toBe(0);
		expect(run(g, 50, 12)).toBe(1);
		expect(g.snapshot()).toMatchObject({ level: 1, phone: false });
	});

	it('keeps the phone and desktop thresholds apart', () => {
		expect(PHONE_TUNING.slowMs).toBeLessThan(1000 / 30);
		expect(DESKTOP_TUNING.slowMs).toBeGreaterThan(1000 / 30);
		// Stepping up needs frames on time at 60 Hz, below the step-down line: the gap is the hysteresis.
		expect(PHONE_TUNING.fastMs).toBeLessThan(PHONE_TUNING.slowMs);
		expect(PHONE_TUNING.upFrames).toBeGreaterThan(PHONE_TUNING.window * 4);
	});
});

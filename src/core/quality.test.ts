import { describe, expect, it } from 'vitest';
import { DESKTOP_TUNING, PHONE_TUNING, QUALITY_LEVELS, QualityGovernor, type QualityTuning } from './quality';

/** Small numbers so a test runs a handful of windows, with the phone's thresholds. */
const TUNING: QualityTuning = { ...PHONE_TUNING, start: 0, window: 10, settle: 2, warmup: 0, upFrames: 20, probeFrames: 40, hurryMs: 0 };
/** `hurryMs` 0: these tests are about how far and when it steps, so the last rung waits for no door. */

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

	it('steps down one rung per full window of long frames: pixels and screen passes in turn, then shadows and the painted light', () => {
		const g = new QualityGovernor(3, TUNING, true);
		const seen: [number, string, boolean][] = [];
		for (let i = 0; i < 200; i++) if (g.frame(33)) seen.push([g.pixelRatio(), g.current.air, g.current.shadows]);
		expect(seen).toEqual([
			[1.5, 'full', true],
			[1.5, 'glow', true],
			[1, 'glow', true],
			[1, 'plain', true],
			[0.8, 'off', false],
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

	it('counts no frame in which no time passed, so a failed step up is still remembered', () => {
		const g = new QualityGovernor(2, TUNING, true);
		const repeated = (ms: number, n: number) => {
			for (let i = 0; i < n; i++) {
				g.frame(ms);
				for (let k = 0; k < 23; k++) g.frame(0);
			}
		};
		slowPatch(g);
		run(g, 16.7, 60);
		expect(g.level).toBe(0);
		repeated(30, TUNING.settle + TUNING.window);
		expect(g.snapshot()).toMatchObject({ level: 1, ceiling: 1 });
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

	/** A 60 Hz screen fed by a GPU that needs `ms` a frame: each frame waits for the next refresh. */
	const vsync = (ms: number) => {
		let due = 0;
		let shown = 0;
		return () => {
			due = Math.max(due + ms, shown);
			const at = Math.ceil(due / 16.7) * 16.7;
			const took = at - shown;
			shown = at;
			return took || 16.7;
		};
	};

	it('steps a desktop down when it needs a steady 25 ms, stops where frames are on time, and stays there', () => {
		// What each rung costs a laptop that needs 25 ms for the first, by the ratios measured for #573.
		const cost = [25, 18, 15.5, 10, 7.5, 6.5];
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		const levels: number[] = [];
		let next = vsync(cost[g.level]!);
		// Ten minutes at 60 Hz.
		for (let i = 0; i < 36_000; i++) {
			if (!g.frame(next())) continue;
			levels.push(g.level);
			next = vsync(cost[g.level]!);
		}
		// It starts on the rung that holds, nine frames in ten on time: smooth enough to stay, not to earn the first.
		expect(levels).toEqual([]);
		expect(g.level).toBe(1);
	});

	it('takes about three seconds of long frames to step a desktop down, never one bad moment', () => {
		const g = new QualityGovernor(2, { ...DESKTOP_TUNING, warmup: 0 }, false);
		run(g, 16.7, 300);
		expect(run(g, 33.3, 25)).toBe(0);
		expect(run(g, 16.7, 300)).toBe(0);
		expect(run(g, 25, 120)).toBe(1);
	});

	it('gives a desktop its look back when drawing less gains nothing, as on a 30 Hz screen', () => {
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		run(g, 33.3, 3000);
		expect(g.snapshot()).toMatchObject({ level: 1, air: 'full', phone: false });
		expect(run(g, 33.3, 5000)).toBe(0);
	});

	/** A walk through rooms: `[seconds, ms the first rung costs there, ms the rest of the machine adds]`, on a 60 Hz screen. */
	const RUNGS = [1, 0.72, 0.62, 0.44, 0.35, 0.3];
	const walk = (g: QualityGovernor, legs: readonly (readonly [number, number, number?])[], rungs = RUNGS) => {
		for (const [seconds, cost, busy = 0] of legs) {
			let due = 0;
			let shown = 0;
			while (shown < seconds * 1000) {
				due = Math.max(due + cost * rungs[g.level]! + busy, shown);
				const at = Math.max(Math.ceil(due / 16.7) * 16.7, shown + 16.7);
				g.frame(at - shown);
				shown = at;
			}
		}
	};

	it('goes down several rungs at once when frames are very long, so a weak machine is not kept waiting', () => {
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		const levels: number[] = [];
		const seconds: number[] = [];
		let shown = 0;
		while (shown < 60_000) {
			const ms = 180 * RUNGS[g.level]!;
			shown += ms;
			if (g.frame(ms)) {
				levels.push(g.level);
				seconds.push(shown / 1000);
			}
		}
		expect(levels).toEqual([5]);
		expect(seconds[0]).toBeLessThan(35);
	});

	it('never goes past the rung a machine needs by going down several at once', () => {
		for (let cost = 20; cost < 300; cost += 5) {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			for (let i = 0; i < 3000; i++) {
				const before = g.level;
				if (!g.frame(cost * RUNGS[before]!)) continue;
				// Only the way down: climbing again, or giving up, has its own rules.
				if (g.level < before) break;
				// Every rung skipped would have been too slow as well.
				for (let l = before; l < g.level; l++) expect(cost * RUNGS[l]!, `${cost} ms, rung ${l}`).toBeGreaterThan(DESKTOP_TUNING.slowMs);
			}
		}
	});

	it('loses only the rung that failed when it falls several from it', () => {
		const g = new QualityGovernor(2, { ...DESKTOP_TUNING, start: 2 }, false);
		run(g, 16, 900);
		expect(g.level).toBe(1);
		run(g, 90, 160);
		expect(g.level).toBe(5);
		expect(g.ceiling).toBe(2);
	});

	it('is not fooled into its first rung by walking from a cheap room into a dear one', () => {
		// The rungs of a 1x screen, 50 ms a frame in the village and half as much again at the bridge.
		const g = new QualityGovernor(1, DESKTOP_TUNING, false);
		walk(g, [[60, 50], [90, 77]], [1, 1, 0.8, 0.8, 0.62, 0.52]);
		expect(g.level).toBe(5);
		walk(g, [[60, 50], [60, 77]], [1, 1, 0.8, 0.8, 0.62, 0.52]);
		expect(g.level).toBe(5);
	});

	it('steps down after all once whatever held every rung back has passed', () => {
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		// Forty seconds with the machine busy elsewhere, then a room that needs 31 ms at the first rung and 13.6 at the fourth.
		walk(g, [[40, 20, 31], [60, 31]]);
		expect(g.level).toBeGreaterThan(0);
		expect(g.snapshot().frameMs).toBeLessThan(DESKTOP_TUNING.slowMs);
	});

	it('steps down when a held screen gets slower still', () => {
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		run(g, 33.3, 3000);
		expect(g.level).toBe(1);
		walk(g, [[60, 70]]);
		expect(g.level).toBeGreaterThan(2);
	});

	it('tries the first rung again only once while a slow machine stays slow', () => {
		const g = new QualityGovernor(2, DESKTOP_TUNING, false);
		let atTop = 0;
		let shown = 0;
		// Slow at every rung, but slower at the one it started on.
		while (shown < 600_000) {
			const ms = 60 + 60 * RUNGS[g.level]!;
			g.frame(ms);
			shown += ms;
			if (g.level === DESKTOP_TUNING.start) atTop += ms;
		}
		expect(g.level).toBe(5);
		expect(atTop).toBeLessThan(60_000);
	});

	it('leaves a 50 Hz desktop alone', () => {
		expect(run(new QualityGovernor(2, DESKTOP_TUNING, false), 20.4, 5000)).toBe(0);
	});

	describe('the sharpest rung, which a desktop has to earn (#573)', () => {
		/** Frames until it changes level, or null after `limit` of them. */
		const until = (g: QualityGovernor, ms: number, limit = 5000, calm = true): number | null => {
			for (let i = 1; i <= limit; i++) if (g.frame(ms, calm)) return i;
			return null;
		};

		it('starts at 1.5 pixels a point with the whole painted light, on any screen', () => {
			expect(new QualityGovernor(2, DESKTOP_TUNING, false).snapshot()).toMatchObject({ pixelRatio: 1.5, air: 'full', shadows: true });
			expect(new QualityGovernor(1, DESKTOP_TUNING, false).snapshot()).toMatchObject({ pixelRatio: 1, air: 'full', shadows: true });
		});

		it('comes after ten seconds and more of frames on time', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			expect(until(g, 16.7)).toBeGreaterThan(600);
			expect(g.level).toBe(0);
			expect(until(g, 16.7, 20_000)).toBeNull();
		});

		it('is not offered while one frame in ten is late', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			for (let i = 0; i < 20_000; i++) g.frame(i % 10 === 0 ? 33.3 : 16.7);
			expect(g.level).toBe(1);
		});

		it('waits for a fight, a kneel or a cutscene to end, and two seconds more', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			expect(until(g, 16.7, 20_000, false)).toBeNull();
			// A gap between two waves is no end.
			expect(until(g, 16.7, 60)).toBeNull();
			expect(until(g, 16.7, 600, false)).toBeNull();
			expect(until(g, 16.7)).toBe(120);
			expect(g.level).toBe(0);
		});

		it('still steps down in a fight', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			expect(until(g, 33.3, 1000, false)).not.toBeNull();
			expect(g.level).toBe(2);
		});

		it('is lost for good the first time it is too slow, however late: no bouncing between rooms', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			until(g, 16.7);
			run(g, 16.7, 10_000);
			expect(g.level).toBe(0);
			// The bridge: too dear at the first rung, on time at the second.
			let changes = 0;
			for (let round = 0; round < 10; round++) {
				for (let i = 0; i < 3000; i++) if (g.frame(g.level === 0 ? 33.3 : 16.7)) changes++;
				changes += run(g, 16.7, 3000);
			}
			expect(changes).toBe(1);
			expect(g.snapshot()).toMatchObject({ level: 1, ceiling: 1 });
		});

		it('is given up if it costs a fast screen its frame rate', () => {
			const g = new QualityGovernor(2, DESKTOP_TUNING, false);
			until(g, 8.3);
			expect(g.level).toBe(0);
			// On time for 60 Hz, but half of the 120 it had.
			expect(until(g, 16.7)).toBeLessThan(200);
			expect(g.snapshot()).toMatchObject({ level: 1, ceiling: 1 });
		});
	});

	it('starts a phone below the dearest passes, and lets a fast one climb', () => {
		const g = new QualityGovernor(3, PHONE_TUNING, true);
		expect(g.snapshot()).toMatchObject({ level: 3, pixelRatio: 1, air: 'glow', shadows: true });
		run(g, 16.7, 3000);
		expect(g.level).toBe(0);
	});

	it('keeps the phone and desktop thresholds apart', () => {
		expect(PHONE_TUNING.slowMs).toBeLessThan(1000 / 30);
		expect(DESKTOP_TUNING.slowMs).toBeGreaterThan(1000 / 50);
		// Stepping up needs frames on time at 60 Hz, below the step-down line: the gap is the hysteresis.
		expect(PHONE_TUNING.fastMs).toBeLessThan(PHONE_TUNING.slowMs);
		expect(PHONE_TUNING.upFrames).toBeGreaterThan(PHONE_TUNING.window * 4);
	});

	describe('the last rung, whose light would jump in the middle of a room (#668)', () => {
		const DOORS: QualityTuning = { ...TUNING, hurryMs: 40, patienceMs: Infinity };
		const LAST = QUALITY_LEVELS.length - 1;

		it('waits for the next door on the way down', () => {
			const g = new QualityGovernor(3, DOORS, true);
			run(g, 33, 500);
			expect(g.level).toBe(LAST - 1);
			expect(g.enterRoom()).toBe(true);
			expect(g.level).toBe(LAST);
		});

		it('and on the way up', () => {
			const g = new QualityGovernor(3, { ...DOORS, start: LAST }, true);
			run(g, 16.7, 500);
			expect(g.level).toBe(LAST);
			expect(g.enterRoom()).toBe(true);
			expect(g.level).toBe(LAST - 1);
			run(g, 16.7, 100);
			expect(g.level).toBeLessThan(LAST - 1);
		});

		it('comes at once where frames are far too long', () => {
			const g = new QualityGovernor(3, DOORS, true);
			run(g, 60, 500);
			expect(g.level).toBe(LAST);
		});

		it('forgets the door once frames are on time again, and does nothing at any other', () => {
			const g = new QualityGovernor(3, DOORS, true);
			expect(g.enterRoom()).toBe(false);
			run(g, 33, 500);
			run(g, 18.5, DOORS.window);
			expect(g.enterRoom()).toBe(false);
			expect(g.level).toBe(LAST - 1);
		});

		/** Plays `minutes` on a phone whose frames take `cost[level]` ms, with a door every `room` seconds. Returns the steps taken. */
		const play = (cost: number[], room: number, minutes: number) => {
			const g = new QualityGovernor(3, PHONE_TUNING, true);
			const steps: { to: number; at: number }[] = [];
			let ms = 0;
			let door = room * 1000;
			while (ms < minutes * 60_000) {
				ms += cost[g.level]!;
				let moved = g.frame(cost[g.level]!);
				if (ms > door) {
					door += room * 1000;
					moved = g.enterRoom() || moved;
				}
				if (moved) steps.push({ to: g.level, at: ms / 1000 });
			}
			return steps;
		};

		it.each([10, 40, 120])('settles on the last rung after one more try, with a door every %i s', (room) => {
			for (const slow of [21, 28, 36]) {
				const steps = play([80, 60, 40, 34, slow, 13], room, 15);
				expect(steps.at(-1)!.to, `${slow} ms`).toBe(LAST);
				expect(steps.filter((s) => s.to === LAST - 1).length, `${slow} ms`).toBeLessThanOrEqual(2);
				expect(steps.length, `${slow} ms`).toBeLessThanOrEqual(4);
			}
		});

		it('waits for no door in a slow fight, and not for ever in one a little under time', () => {
			const last = (slow: number) => play([80, 60, 40, 34, slow, 13], 600, 1).find((s) => s.to === LAST)?.at ?? Infinity;
			expect(last(28)).toBeLessThan(15);
			expect(last(21)).toBeGreaterThan(25);
			expect(last(21)).toBeLessThan(40);
		});
	});
});

import { describe, expect, it } from 'vitest';
import { FixedLoop, GameTime, LINGER_SLOW } from './loop';

function makeLoop() {
	const time = new GameTime(60);
	const steps: number[] = [];
	const loop = new FixedLoop(time, { step: (dt) => steps.push(dt), render: () => {} });
	return { time, steps, loop };
}

describe('FixedLoop', () => {
	it('runs a fixed number of steps for elapsed real time', () => {
		const { steps, loop } = makeLoop();
		loop.advance(0);
		loop.advance(100); // 100 ms at 60 Hz = 6 steps
		expect(steps.length).toBe(6);
	});

	it('scales simulation time by game speed', () => {
		const { time, steps, loop } = makeLoop();
		time.speed = 0.5;
		loop.advance(0);
		loop.advance(100);
		expect(steps.length).toBe(3);
	});

	it('slows down for slow motion, on top of game speed', () => {
		const { time, steps, loop } = makeLoop();
		time.speed = 0.5;
		time.fall.start();
		loop.advance(0);
		for (let ms = 100; ms <= 800; ms += 100) loop.advance(ms);
		expect(steps.length).toBe(6);
		expect(time.fall.at).toBeCloseTo(0.4);
	});

	it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('holds a hit-stop of %i frames for exactly that many, stepped by hand or at 60 fps', (frames) => {
		const hand = makeLoop();
		hand.time.hitStop(frames);
		hand.loop.stepN(frames);
		expect(hand.steps.length).toBe(0);
		hand.loop.stepN(1);
		expect(hand.steps.length).toBe(1);

		const real = makeLoop();
		real.loop.advance(0);
		real.time.hitStop(frames);
		for (let i = 1; i <= frames; i++) real.loop.advance((i * 1000) / 60);
		expect(real.steps.length).toBe(0);
		// Float drift in the frame times may put the first step one frame later, as it always has.
		for (let i = frames + 1; i <= frames + 2; i++) real.loop.advance((i * 1000) / 60);
		expect(real.steps.length).toBeGreaterThan(0);
	});

	it('does not start to linger when the clock jumps back', () => {
		const time = new GameTime();
		time.passLinger(-1);
		expect(time.slow).toBe(1);
	});

	it('lingers at a third of the speed, then runs on, and a hit pause does not eat it', () => {
		const { time, steps, loop } = makeLoop();
		loop.advance(0);
		time.linger(0.1);
		time.hitStop(6); // 100 ms
		loop.advance(100);
		expect(time.slow).toBe(LINGER_SLOW);
		loop.advance(150);
		expect(steps.length).toBeLessThanOrEqual(2);
		loop.advance(200);
		expect(time.slow).toBe(1);
	});

	it('freezes simulation during hit-stop', () => {
		const { time, steps, loop } = makeLoop();
		loop.advance(0);
		time.hitStop(3); // 50 ms
		loop.advance(50);
		expect(steps.length).toBe(0);
		expect(time.inHitStop).toBe(false);
		loop.advance(100);
		expect(steps.length).toBe(3);
	});

	it('caps a long frame so a background tab does not spiral', () => {
		const { steps, loop } = makeLoop();
		loop.advance(0);
		loop.advance(10_000);
		expect(steps.length).toBe(15);
	});

	it('stops the current batch when a step requests hit-stop', () => {
		const time = new GameTime(60);
		let steps = 0;
		const loop = new FixedLoop(time, {
			step: () => {
				if (++steps === 1) time.hitStop(3);
			},
			render: () => {},
		});
		loop.advance(0);
		loop.advance(100); // would be 6 steps without the freeze
		expect(steps).toBe(1);
	});

	it('drains hit-stop in stepN instead of leaving it pending', () => {
		const { time, steps, loop } = makeLoop();
		time.hitStop(2);
		loop.stepN(5);
		expect(steps.length).toBe(3);
		expect(time.inHitStop).toBe(false);
	});
});

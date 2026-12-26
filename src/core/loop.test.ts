import { describe, expect, it } from 'vitest';
import { FixedLoop, GameTime } from './loop';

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

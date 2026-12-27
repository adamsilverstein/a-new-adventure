import { describe, expect, it } from 'vitest';
import { HeirMotor, type MotorInput } from './motor';
import { Stride, type StrideStep } from './stride';
import { DEFAULT_TUNING } from './tuning';

const DT = 1 / 60;
const steady: StrideStep = { quiet: true, running: true, moved: true };

/** A heir running east, their motor paced by their stride as player/ does it. */
function runner() {
	const stride = new Stride();
	const motor = new HeirMotor({ ...DEFAULT_TUNING });
	const step = (over: Partial<StrideStep> = {}, input: Partial<MotorInput> = {}) => {
		if (input.dash || input.attack) stride.stop();
		stride.step(DT, { ...steady, ...over });
		if (input.dash || input.attack) stride.stop();
		motor.pace = stride.pace;
		return motor.step(DT, { move: { x: 1, z: 0 }, dash: false, attack: false, aim: null, ...input });
	};
	const run = (seconds: number, over: Partial<StrideStep> = {}) => {
		for (let i = 0; i < Math.round(seconds / DT); i++) step(over);
	};
	return { stride, motor, step, run };
}

describe('Stride', () => {
	it('starts only after a second and a half of running, and builds to a quarter faster', () => {
		const { motor, run } = runner();
		run(1.4);
		expect(motor.velocity.x).toBeLessThanOrEqual(7);
		run(0.8);
		expect(motor.velocity.x).toBeCloseTo(8.75, 1);
		run(5);
		expect(motor.velocity.x).toBeLessThanOrEqual(8.75);
	});

	it('starts sooner in a room with no enemy left, and keeps on into one where some sleep', () => {
		const { stride, run } = runner();
		run(0.75, { cleared: true });
		expect(stride.amount).toBe(0);
		run(0.2, { cleared: true });
		expect(stride.amount).toBeGreaterThan(0.2);
		run(0.4);
		expect(stride.amount).toBe(1);
	});

	it('is gone within a tenth of a second of an enemy waking, the step it takes to be seen included', () => {
		const { motor, step, run } = runner();
		run(3);
		// enemies/ runs after player/, so the waking is only seen on the next step.
		step();
		for (let i = 0; i < 5; i++) step({ quiet: false });
		expect(motor.velocity.x).toBeLessThanOrEqual(DEFAULT_TUNING.runSpeed);
	});

	it('has to be earned again after a stop', () => {
		const { stride, run } = runner();
		run(3);
		run(0.1, { running: false });
		expect(stride.amount).toBe(0);
		run(1.4);
		expect(stride.amount).toBe(0);
	});

	it('lasts through a doorway but not against a wall', () => {
		const { stride, run } = runner();
		run(3);
		run(0.1, { moved: false });
		run(0.1);
		expect(stride.amount).toBe(1);
		run(0.3, { moved: false });
		expect(stride.amount).toBe(0);
	});

	it('makes a dash no longer and no faster, and leaves it at the ordinary run', () => {
		const dash = (seconds: number) => {
			const { motor, step, run } = runner();
			run(seconds);
			const deltas = [step({}, { dash: true }).delta.x];
			while (motor.dashing) deltas.push(step().delta.x);
			return { deltas, exit: motor.velocity.x };
		};
		expect(dash(3)).toEqual(dash(1));
	});

	it('gives a swing the same step forward', () => {
		const swing = (seconds: number) => {
			const { step, run } = runner();
			run(seconds);
			return [step({}, { attack: true }), step(), step(), step()].map((s) => s.delta.x);
		};
		expect(swing(3)).toEqual(swing(1));
	});
});

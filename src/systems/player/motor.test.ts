import { describe, expect, it } from 'vitest';
import { HeirMotor, type MotorInput, type MotorStep } from './motor';
import { DEFAULT_TUNING } from './tuning';

const DT = 1 / 60;
const idle: MotorInput = { move: { x: 0, z: 0 }, dash: false, attack: false, aim: null };

function run(motor: HeirMotor, steps: number, input: Partial<MotorInput> = {}): MotorStep[] {
	const out: MotorStep[] = [];
	for (let i = 0; i < steps; i++) out.push(motor.step(DT, { ...idle, ...input }));
	return out;
}

const travelled = (steps: MotorStep[]): number => Math.hypot(steps.reduce((s, x) => s + x.delta.x, 0), steps.reduce((s, x) => s + x.delta.z, 0));

describe('HeirMotor', () => {
	it('reaches run speed within 100 ms and stops as fast', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 6, { move: { x: 1, z: 0 } });
		expect(m.velocity.x).toBeGreaterThan(DEFAULT_TUNING.runSpeed * 0.9);
		run(m, 6);
		expect(Math.abs(m.velocity.x)).toBeLessThan(DEFAULT_TUNING.runSpeed * 0.1);
	});

	it('moves on the very first step of input', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		const [first] = run(m, 1, { move: { x: 0, z: -1 } });
		expect(first!.delta.z).toBeLessThan(0);
		expect(m.facing).toEqual({ x: 0, z: -1 });
	});

	it('dashes instantly along the stick, covers the dash distance, then flows into running', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		const [first] = run(m, 1, { dash: true, move: { x: 1, z: 0 } });
		expect(first!.dashStarted).toEqual({ x: 1, z: 0 });
		expect(first!.delta.x).toBeCloseTo(DEFAULT_TUNING.dashSpeed * DT);
		const rest = run(m, 20, { move: { x: 1, z: 0 } });
		const ended = rest.findIndex((s) => s.dashEnded);
		expect(ended).toBeGreaterThan(0);
		const dashDistance = travelled([first!, ...rest.slice(0, ended + 1)]);
		expect(dashDistance).toBeCloseTo(DEFAULT_TUNING.dashSpeed * DEFAULT_TUNING.dashTime, 1);
		expect(m.velocity.x).toBeCloseTo(DEFAULT_TUNING.runSpeed, 0);
	});

	it('dashes along facing with no stick input', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		m.facing = { x: -1, z: 0 };
		const [s] = run(m, 1, { dash: true });
		expect(s!.dashStarted).toEqual({ x: -1, z: 0 });
	});

	it('buffers a dash pressed during cooldown', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 1, { dash: true });
		const steps = run(m, 9);
		expect(steps.some((s) => s.dashEnded)).toBe(true);
		run(m, 1, { dash: true });
		const later = run(m, 12);
		expect(later.some((s) => s.dashStarted)).toBe(true);
	});

	it('chains a three-hit combo inside the window and resets after it', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		const combos: number[] = [];
		for (let i = 0; i < 4; i++) {
			const steps = run(m, 1, { attack: true }).concat(run(m, 19));
			combos.push(...steps.flatMap((s) => (s.swing ? [s.swing.combo] : [])));
		}
		expect(combos).toEqual([0, 1, 2, 0]);
		run(m, 60);
		const [s] = run(m, 1, { attack: true });
		expect(s!.swing!.combo).toBe(0);
	});

	it('buffers an attack pressed during recovery', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 1, { attack: true });
		const [early] = run(m, 1, { attack: true });
		expect(early!.swing).toBeNull();
		const later = run(m, 15);
		expect(later.filter((s) => s.swing)).toHaveLength(1);
	});

	it('turns an attack mid-dash into a dash strike that ends the dash', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 1, { dash: true, move: { x: 0, z: 1 } });
		const [s] = run(m, 1, { attack: true });
		expect(s!.dashEnded).toBe(true);
		expect(s!.swing).toMatchObject({ combo: -1, damage: DEFAULT_TUNING.dashStrikeDamage, direction: { x: 0, z: 1 } });
		expect(m.dashing).toBe(false);
	});

	it('keeps the full dash when an attack was buffered just before it', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 1, { attack: true });
		run(m, 1, { attack: true });
		const [first] = run(m, 1, { dash: true, move: { x: 1, z: 0 } });
		expect(first!.dashStarted).not.toBeNull();
		expect(first!.swing).toBeNull();
		const rest = run(m, 20, { move: { x: 1, z: 0 } });
		const ended = rest.findIndex((s) => s.dashEnded);
		expect(rest.some((s) => s.swing)).toBe(false);
		expect(travelled([first!, ...rest.slice(0, ended + 1)])).toBeCloseTo(DEFAULT_TUNING.dashSpeed * DEFAULT_TUNING.dashTime, 1);
	});

	it('lets a dash cancel attack recovery', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 1, { attack: true });
		const [s] = run(m, 1, { dash: true });
		expect(s!.dashStarted).not.toBeNull();
		expect(m.recovery).toBe(0);
	});

	it('aims attacks at the aim point over the stick', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		const [s] = run(m, 1, { attack: true, move: { x: 1, z: 0 }, aim: { x: 0, z: -3 } });
		expect(s!.swing!.direction).toEqual({ x: 0, z: -1 });
		expect(m.facing).toEqual({ x: 0, z: -1 });
	});

	it('slows movement while an attack recovers', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		run(m, 10, { move: { x: 1, z: 0 } });
		run(m, 1, { attack: true, move: { x: 1, z: 0 } });
		run(m, 6, { move: { x: 1, z: 0 } });
		expect(m.velocity.x).toBeLessThan(DEFAULT_TUNING.runSpeed * 0.6);
	});

	it('decays knockback', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		m.push({ x: 10, z: 0 });
		const steps = run(m, 30);
		expect(steps[0]!.delta.x).toBeGreaterThan(0.1);
		expect(Math.abs(m.knockback.x)).toBeLessThan(0.1);
	});
});

describe('HeirMotor heavy smash', () => {
	it('enlarges the finisher and dash strike, not the opening hits, and survives reset', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		m.heavy = true;
		m.reset();
		const swings: MotorStep['swing'][] = [];
		for (let i = 0; i < 3; i++) swings.push(...run(m, 1, { attack: true }).concat(run(m, 19)).map((s) => s.swing).filter(Boolean));
		expect(swings.map((s) => s!.radius)).toEqual([1, 1, 1.3 * DEFAULT_TUNING.heavyRadiusScale]);
		expect(swings[2]!.damage).toBe(DEFAULT_TUNING.attackDamage[2]! + DEFAULT_TUNING.heavyDamageBonus);
		run(m, 30);
		run(m, 1, { dash: true });
		const [strike] = run(m, 1, { attack: true });
		expect(strike!.swing!.radius).toBeCloseTo(DEFAULT_TUNING.dashStrikeRadius * DEFAULT_TUNING.heavyRadiusScale);
	});
});

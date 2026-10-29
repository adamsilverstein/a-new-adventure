import { describe, expect, it } from 'vitest';
import { modsFor } from '../src/systems/magic/rules';
import { HeirMotor, type MotorInput } from '../src/systems/player/motor';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';

const DT = 1 / 60;
const idle: MotorInput = { move: { x: 0, z: 0 }, dash: false, attack: false, aim: null };

// Systems can't import each other, so this parity check lives outside src/systems.
describe('founder\'s gauntlets', () => {
	it('give player/ the M1 heavy finisher and dash strike: 1.5x radius, +1 damage', () => {
		const m = new HeirMotor({ ...DEFAULT_TUNING });
		m.mods = modsFor({ 'founders-gauntlets': 1 });
		const swings = [];
		for (let i = 0; i < 3; i++) {
			swings.push(m.step(DT, { ...idle, attack: true }).swing!);
			for (let j = 0; j < 19; j++) m.step(DT, idle);
		}
		expect(swings[2]).toMatchObject({ radius: 1.3 * 1.5, damage: 3 });
		for (let j = 0; j < 30; j++) m.step(DT, idle);
		m.step(DT, { ...idle, dash: true });
		const strike = m.step(DT, { ...idle, attack: true }).swing!;
		expect(strike.radius).toBeCloseTo(1.4 * 1.5);
		expect(strike.damage).toBe(3);
	});
});

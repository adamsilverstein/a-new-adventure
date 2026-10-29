import { describe, expect, it } from 'vitest';
import { ACTIONS, DEFAULT_BINDINGS } from './bindings';

describe('DEFAULT_BINDINGS', () => {
	it('binds every action on keyboard and gamepad', () => {
		for (const action of ACTIONS) {
			expect(DEFAULT_BINDINGS.keyboard[action].length, `keyboard ${action}`).toBeGreaterThan(0);
			expect(DEFAULT_BINDINGS.gamepad[action].length, `gamepad ${action}`).toBeGreaterThan(0);
		}
	});

	it('never binds one input to two actions', () => {
		for (const device of ['keyboard', 'gamepad'] as const) {
			const seen = new Map<string | number, string>();
			for (const action of ACTIONS) {
				for (const code of DEFAULT_BINDINGS[device][action]) {
					expect(seen.get(code), `${device} ${code}`).toBeUndefined();
					seen.set(code, action);
				}
			}
		}
	});

	it('puts dash on A and attack on X, gamepad first', () => {
		expect(DEFAULT_BINDINGS.gamepad.dash[0]).toBe(0);
		expect(DEFAULT_BINDINGS.gamepad.attack[0]).toBe(2);
	});
});

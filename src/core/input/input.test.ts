import { describe, expect, it } from 'vitest';
import { EventBus } from '../bus';
import { DEFAULT_BINDINGS } from './bindings';
import { Input } from './input';

function key(target: EventTarget, type: 'keydown' | 'keyup', code: string): void {
	target.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
}

function setup() {
	const target = new EventTarget();
	const input = new Input(DEFAULT_BINDINGS, new EventBus());
	input.attach(target as unknown as Window, target as unknown as HTMLElement);
	return { target, input };
}

describe('Input', () => {
	it('maps keys to actions and latches the press for one step', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'Space');
		input.poll();
		expect(input.pressed('dash')).toBe(true);
		expect(input.held('dash')).toBe(true);
		input.endStep();
		input.poll();
		expect(input.pressed('dash')).toBe(false);
		expect(input.held('dash')).toBe(true);
	});

	it('does not lose a tap released before the next poll', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyJ');
		key(target, 'keyup', 'KeyJ');
		input.poll();
		expect(input.pressed('attack')).toBe(true);
	});

	it('builds a normalised move axis and honours rebinding', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyD');
		key(target, 'keydown', 'KeyS');
		input.poll();
		const m = input.move();
		expect(Math.hypot(m.x, m.y)).toBeCloseTo(1);
		input.setBindings({ ...DEFAULT_BINDINGS, keyboard: { ...DEFAULT_BINDINGS.keyboard, dash: ['KeyL'] } });
		key(target, 'keydown', 'KeyL');
		input.poll();
		expect(input.pressed('dash')).toBe(true);
	});

	it('accepts injected actions for tests', () => {
		const { input } = setup();
		input.inject('interact', true);
		input.poll();
		expect(input.pressed('interact')).toBe(true);
	});
});

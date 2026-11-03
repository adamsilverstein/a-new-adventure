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
	it('stops a bound Tab and middle click from moving focus or autoscrolling', () => {
		const { target } = setup();
		const tab = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab', repeat: false });
		target.dispatchEvent(tab);
		expect(tab.defaultPrevented).toBe(true);
		const middle = Object.assign(new Event('mousedown', { cancelable: true }), { button: 1 });
		target.dispatchEvent(middle);
		expect(middle.defaultPrevented).toBe(true);
		const left = Object.assign(new Event('mousedown', { cancelable: true }), { button: 0 });
		target.dispatchEvent(left);
		expect(left.defaultPrevented).toBe(false);
	});

	it('leaves Tab alone once it is unbound', () => {
		const target = new EventTarget();
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.map = ['KeyM'];
		new Input(bindings, new EventBus()).attach(target as unknown as Window, target as unknown as HTMLElement);
		const tab = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab', repeat: false });
		target.dispatchEvent(tab);
		expect(tab.defaultPrevented).toBe(false);
	});

	it('says whether a press came from the mouse, so a click attack can aim at the cursor', () => {
		const { target, input } = setup();
		target.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
		input.poll();
		expect(input.pressed('attack')).toBe(true);
		expect(input.pressedByMouse('attack')).toBe(true);
		input.endStep();
		expect(input.pressedByMouse('attack')).toBe(false);
		target.dispatchEvent(Object.assign(new Event('mouseup'), { button: 0 }));
		input.poll();
		key(target, 'keydown', 'KeyJ');
		input.poll();
		expect(input.pressed('attack')).toBe(true);
		expect(input.pressedByMouse('attack')).toBe(false);
	});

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

	it('clears only the named actions\' edges when given some', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'Escape');
		key(target, 'keydown', 'Space');
		input.poll();
		input.endStep(['pause']);
		expect(input.pressed('pause')).toBe(false);
		expect(input.pressed('dash')).toBe(true);
	});

	it('drops the mouse source with the edge: a Resume click held on close never aims an attack', () => {
		const { target, input } = setup();
		// Mouse0 is attack: the click that closed the menu is still down when the partial endStep runs.
		target.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
		input.poll();
		expect(input.pressedByMouse('attack')).toBe(true);
		input.endStep(['attack']);
		expect(input.pressed('attack')).toBe(false);
		expect(input.pressedByMouse('attack')).toBe(false);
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

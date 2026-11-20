import { describe, expect, it, vi } from 'vitest';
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

	it('counts a second tap made before the next poll as a second press', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyE');
		input.poll();
		expect(input.pressed('interact')).toBe(true);
		input.nextStep();
		expect(input.pressed('interact')).toBe(false);
		// Released and pressed again inside one frame: the held state never reads false.
		key(target, 'keyup', 'KeyE');
		key(target, 'keydown', 'KeyE');
		input.poll();
		expect(input.held('interact')).toBe(true);
		expect(input.released('interact')).toBe(false);
		expect(input.pressed('interact')).toBe(true);
	});

	it('hands two taps inside one frame to two steps, one press each', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyJ');
		key(target, 'keyup', 'KeyJ');
		key(target, 'keydown', 'KeyJ');
		input.poll();
		expect(input.pressed('attack')).toBe(true);
		input.nextStep();
		expect(input.pressed('attack')).toBe(true);
		input.nextStep();
		expect(input.pressed('attack')).toBe(false);
		expect(input.held('attack')).toBe(true);
	});

	it('sees a press that follows a tap shorter than a frame', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'Space');
		key(target, 'keyup', 'Space');
		input.poll();
		input.nextStep();
		// The tap still reads as held for this one poll, so the next down must not be taken for the same hold.
		expect(input.held('dash')).toBe(true);
		key(target, 'keydown', 'Space');
		input.poll();
		expect(input.pressed('dash')).toBe(true);
		expect(input.released('dash')).toBe(false);
	});

	it('reads a tap inside one frame as held for that poll and released on the next, as before', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyJ');
		key(target, 'keyup', 'KeyJ');
		input.poll();
		expect(input.held('attack')).toBe(true);
		expect(input.released('attack')).toBe(false);
		input.nextStep();
		input.poll();
		expect(input.held('attack')).toBe(false);
		expect(input.released('attack')).toBe(true);
		expect(input.pressed('attack')).toBe(false);
	});

	it('gives one press while a second key of the same action goes down and up', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyJ');
		key(target, 'keydown', 'KeyZ');
		key(target, 'keyup', 'KeyZ');
		key(target, 'keydown', 'KeyZ');
		input.poll();
		input.nextStep();
		expect(input.pressed('attack')).toBe(false);
	});

	it('counts two clicks inside one frame and keeps each press\'s source', () => {
		const { target, input } = setup();
		const mouse = (type: string) => target.dispatchEvent(Object.assign(new Event(type), { button: 0 }));
		mouse('mousedown');
		mouse('mouseup');
		mouse('mousedown');
		mouse('mouseup');
		input.poll();
		expect(input.pressedByMouse('attack')).toBe(true);
		input.nextStep();
		expect(input.pressedByMouse('attack')).toBe(true);
		input.nextStep();
		expect(input.pressed('attack')).toBe(false);
		// A click then a key: the second press is the key's.
		mouse('mousedown');
		mouse('mouseup');
		key(target, 'keydown', 'KeyJ');
		input.poll();
		expect(input.pressedByMouse('attack')).toBe(true);
		input.nextStep();
		expect(input.pressed('attack')).toBe(true);
		expect(input.pressedByMouse('attack')).toBe(false);
		input.nextStep();
		expect(input.pressed('attack')).toBe(false);
	});

	it('keeps at most two presses waiting, so taps made while no step runs never come out as a burst', () => {
		const { target, input } = setup();
		// Hit-stop, or the closing key still held after a menu: polls go on and no step takes a press.
		for (let i = 0; i < 4; i++) {
			key(target, 'keydown', 'KeyE');
			key(target, 'keyup', 'KeyE');
			input.poll();
		}
		// One long frame.
		for (let i = 0; i < 4; i++) {
			key(target, 'keydown', 'Space');
			key(target, 'keyup', 'Space');
		}
		input.poll();
		for (const action of ['interact', 'dash'] as const) expect(input.pressed(action)).toBe(true);
		input.nextStep();
		for (const action of ['interact', 'dash'] as const) expect(input.pressed(action)).toBe(true);
		input.nextStep();
		for (const action of ['interact', 'dash'] as const) expect(input.pressed(action)).toBe(false);
	});

	it('still reads a tap past the cap as held for its poll', () => {
		const { target, input } = setup();
		for (let i = 0; i < 3; i++) {
			key(target, 'keydown', 'KeyE');
			key(target, 'keyup', 'KeyE');
			input.poll();
			expect(input.held('interact')).toBe(true);
		}
		input.poll();
		expect(input.held('interact')).toBe(false);
		expect(input.released('interact')).toBe(true);
	});

	it('drops every waiting press on endStep, so a menu\'s presses never reach the game', () => {
		const { target, input } = setup();
		for (let i = 0; i < 3; i++) {
			key(target, 'keydown', 'Enter');
			key(target, 'keyup', 'Enter');
		}
		key(target, 'keydown', 'Space');
		key(target, 'keyup', 'Space');
		key(target, 'keydown', 'Space');
		input.poll();
		input.endStep(['interact']);
		expect(input.pressed('interact')).toBe(false);
		expect(input.pressed('dash')).toBe(true);
		input.endStep();
		expect(input.pressed('dash')).toBe(false);
	});

	it('releases held keys when the window loses focus', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyJ');
		input.poll();
		input.nextStep();
		target.dispatchEvent(new Event('blur'));
		input.poll();
		expect(input.held('attack')).toBe(false);
		expect(input.released('attack')).toBe(true);
		key(target, 'keydown', 'KeyJ');
		input.poll();
		expect(input.pressed('attack')).toBe(true);
	});

	it('reads a gamepad button once per poll: a release and press between two polls is one hold', () => {
		const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
		const pad = { connected: true, axes: [0, 0], buttons };
		vi.stubGlobal('navigator', { getGamepads: () => [pad] });
		try {
			const { input } = setup();
			buttons[2]!.pressed = true;
			input.poll();
			expect(input.pressed('attack')).toBe(true);
			input.nextStep();
			// Up and down again with no poll between: the Gamepad API has no button events to count.
			buttons[2]!.pressed = false;
			buttons[2]!.pressed = true;
			input.poll();
			expect(input.pressed('attack')).toBe(false);
			expect(input.held('attack')).toBe(true);
			buttons[2]!.pressed = false;
			input.poll();
			buttons[2]!.pressed = true;
			input.poll();
			expect(input.pressed('attack')).toBe(true);
		} finally {
			vi.unstubAllGlobals();
		}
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

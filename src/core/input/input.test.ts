import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../bus';
import type { GameEvents } from '../events';
import { DEFAULT_BINDINGS } from './bindings';
import { bootDevice, Input } from './input';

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

	describe('the time between presses (#645)', () => {
		/** An event as the browser would date it. */
		const at = (type: string, ms: number, init: object) => Object.defineProperty(Object.assign(new Event(type), init), 'timeStamp', { value: ms });
		const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
		const DEVICES = {
			key: ({ target }: ReturnType<typeof setup>, ms: number, down: boolean) => void target.dispatchEvent(at(down ? 'keydown' : 'keyup', ms, { code: 'KeyJ', repeat: false })),
			mouse: ({ target }: ReturnType<typeof setup>, ms: number, down: boolean) => void target.dispatchEvent(at(down ? 'mousedown' : 'mouseup', ms, { button: 0 })),
			touch: ({ input }: ReturnType<typeof setup>, ms: number, down: boolean) => (down ? input.touch.press('attack', 1, ms) : input.touch.release('attack', 1)),
			gamepad: (_: ReturnType<typeof setup>, _ms: number, down: boolean) => void (buttons[2]!.pressed = down),
		};
		/** The gap after presses at `presses` ms, each held for 40 ms, read by frames at `frames` ms. */
		const gap = (device: keyof typeof DEVICES, presses: number[], frames: number[]) => {
			vi.stubGlobal('navigator', { getGamepads: () => (device === 'gamepad' ? [{ connected: true, axes: [0, 0], buttons }] : []) });
			try {
				const rig = setup();
				const changes = presses.flatMap((ms) => [{ ms, down: true }, { ms: ms + 40, down: false }]);
				let last = frames[0]!;
				for (const now of frames) {
					while (changes.length && changes[0]!.ms <= now) DEVICES[device](rig, changes[0]!.ms, changes.shift()!.down);
					// The game caps the length of a long frame, and passes the frame's own time beside it.
					rig.input.poll(Math.min(0.25, (now - last) / 1000), now);
					last = now;
				}
				return rig.input.pressGap('attack');
			} finally {
				vi.unstubAllGlobals();
				for (const b of buttons) b.pressed = false;
			}
		};
		const every = (ms: number, from: number, to: number) => Array.from({ length: Math.floor((to - from) / ms) + 1 }, (_, i) => from + i * ms);

		it.each(['key', 'mouse', 'touch'] as const)('is the time between the events, though a slow frame read the first one late: %s', (device) => {
			expect(gap(device, [5010, 5260], [...every(16, 4984, 5000), ...every(16, 5200, 5400)])).toBeCloseTo(0.25);
			// Longer than the cap on a frame.
			expect(gap(device, [5010, 5700], [5000, 5600, 5616, 5716])).toBeCloseTo(0.69);
			expect(gap(device, [5010, 5160], [5000, 5200])).toBeCloseTo(0.15);
		});

		it('is the longest it can have been on a gamepad, which has no events: a frame more than it looks', () => {
			// A 0.2 s frame round the first press.
			expect(gap('gamepad', [5180, 5430], [5000, ...every(50, 5200, 5600)])).toBeGreaterThanOrEqual(0.25);
			expect(gap('gamepad', [5010, 5220], every(50, 5000, 5400))).toBeGreaterThan(0.2);
			// Someone hammering it is still seen for what they are.
			expect(gap('gamepad', [5010, 5130], every(16, 5000, 5300))).toBeLessThanOrEqual(0.2);
		});

		it('counts an event with no time, or one from another clock, from the frame that read it', () => {
			const frames = every(20, 5000, 5400);
			for (const stray of [0, 1, 9_000_000]) {
				const { target, input } = setup();
				for (const now of frames) {
					if (now === 5100 || now === 5200) {
						target.dispatchEvent(at('keydown', stray, { code: 'KeyJ', repeat: false }));
						target.dispatchEvent(at('keyup', stray, { code: 'KeyJ', repeat: false }));
					}
					input.poll(0.02, now);
				}
				expect(input.pressGap('attack')).toBeCloseTo(0.12);
			}
		});

		it('runs on in hand-stepped frames, and is endless before a second press', () => {
			const { target, input } = setup();
			expect(input.pressGap('attack')).toBe(Infinity);
			const tap = () => {
				key(target, 'keydown', 'KeyJ');
				key(target, 'keyup', 'KeyJ');
			};
			tap();
			input.poll(0.05);
			expect(input.pressGap('attack')).toBe(Infinity);
			for (let i = 0; i < 3; i++) input.poll(0.05);
			tap();
			input.poll(0.05);
			expect(input.pressGap('attack')).toBeCloseTo(0.25);
			expect(input.pressGap('dash')).toBe(Infinity);
		});
	});

	it('reports a new press for one frame, even one let go and pressed again between two polls (#600)', () => {
		const { target, input } = setup();
		key(target, 'keydown', 'KeyE');
		input.poll();
		expect(input.pressedThisFrame('interact')).toBe(true);
		// A step consuming it leaves it for this frame; still held, it is not new again.
		input.nextStep();
		expect(input.pressedThisFrame('interact')).toBe(true);
		input.poll();
		expect(input.pressedThisFrame('interact')).toBe(false);
		key(target, 'keyup', 'KeyE');
		key(target, 'keydown', 'KeyE');
		input.poll();
		expect(input.pressedThisFrame('interact')).toBe(true);
		key(target, 'keyup', 'KeyE');
		input.poll();
		key(target, 'keydown', 'KeyE');
		key(target, 'keyup', 'KeyE');
		input.poll();
		expect(input.pressedThisFrame('interact')).toBe(true);
	});

	it('leaves Tab alone behind the title, where it moves between the buttons', () => {
		const { target, input } = setup();
		const tab = () => {
			const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab', repeat: false });
			target.dispatchEvent(e);
			return e.defaultPrevented;
		};
		input.keepsTab = false;
		expect(tab()).toBe(false);
		input.keepsTab = true;
		expect(tab()).toBe(true);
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

	it('drops the newest press past the cap, so key, key, click keeps the two keys', () => {
		const { target, input } = setup();
		const mouse = (type: string) => target.dispatchEvent(Object.assign(new Event(type), { button: 0 }));
		key(target, 'keydown', 'KeyJ');
		key(target, 'keyup', 'KeyJ');
		key(target, 'keydown', 'KeyJ');
		key(target, 'keyup', 'KeyJ');
		mouse('mousedown');
		mouse('mouseup');
		input.poll();
		// The second swing doesn't turn to the cursor.
		for (let i = 0; i < 2; i++) {
			expect(input.pressed('attack')).toBe(true);
			expect(input.pressedByMouse('attack')).toBe(false);
			input.nextStep();
		}
		expect(input.pressed('attack')).toBe(false);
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

	describe('touch', () => {
		/** A touch event with `fingers` left on the screen, at `at` ms. */
		function touch(target: EventTarget, type: 'touchstart' | 'touchend' | 'touchcancel', fingers: number, at = 0): Event {
			const e = Object.assign(new Event(type, { cancelable: true }), { touches: { length: fingers } });
			Object.defineProperty(e, 'timeStamp', { value: at });
			target.dispatchEvent(e);
			return e;
		}
		function mouse(target: EventTarget, type: 'mousedown' | 'mouseup' | 'mousemove', at: number, extra: object = {}): void {
			const e = Object.assign(new Event(type), { button: 0, clientX: 0, clientY: 0, ...extra });
			Object.defineProperty(e, 'timeStamp', { value: at });
			target.dispatchEvent(e);
		}
		function withDevices() {
			const target = new EventTarget();
			const bus = new EventBus<GameEvents>();
			const devices: string[] = [];
			bus.on('input:device', ({ device }) => devices.push(device));
			const input = new Input(DEFAULT_BINDINGS, bus);
			input.attach(target as unknown as Window, target as unknown as HTMLElement);
			return { target, input, devices };
		}

		it('holds and releases an action with a key\'s edges', () => {
			const { input } = setup();
			input.touch.press('dash');
			input.poll();
			expect(input.pressed('dash')).toBe(true);
			expect(input.held('dash')).toBe(true);
			expect(input.pressedByMouse('dash')).toBe(false);
			input.nextStep();
			input.poll();
			expect(input.pressed('dash')).toBe(false);
			expect(input.held('dash')).toBe(true);
			input.touch.release('dash');
			input.poll();
			expect(input.held('dash')).toBe(false);
			expect(input.released('dash')).toBe(true);
			input.nextStep();
			expect(input.released('dash')).toBe(false);
		});

		it('does not lose a tap shorter than a frame', () => {
			const { input } = setup();
			input.touch.press('attack');
			input.touch.release('attack');
			input.poll();
			expect(input.pressed('attack')).toBe(true);
			expect(input.held('attack')).toBe(true);
			input.nextStep();
			input.poll();
			expect(input.pressed('attack')).toBe(false);
			expect(input.held('attack')).toBe(false);
			expect(input.released('attack')).toBe(true);
		});

		it('hands two taps inside one frame to two steps, as keys do', () => {
			const { input } = setup();
			input.touch.tap('interact');
			input.touch.tap('interact');
			input.poll();
			expect(input.pressed('interact')).toBe(true);
			input.nextStep();
			expect(input.pressed('interact')).toBe(true);
			input.nextStep();
			expect(input.pressed('interact')).toBe(false);
		});

		it('keeps an action held until every finger on it lifts, with one press between them', () => {
			const { input } = setup();
			input.touch.press('attack', 1);
			input.touch.press('attack', 2);
			input.poll();
			input.nextStep();
			expect(input.pressed('attack')).toBe(false);
			input.touch.release('attack', 1);
			input.poll();
			expect(input.held('attack')).toBe(true);
			expect(input.released('attack')).toBe(false);
			input.touch.release('attack', 2);
			input.poll();
			expect(input.released('attack')).toBe(true);
		});

		it('counts a touch press on top of a held key as the same hold', () => {
			const { target, input } = setup();
			key(target, 'keydown', 'KeyJ');
			input.poll();
			input.nextStep();
			input.touch.press('attack');
			input.poll();
			expect(input.pressed('attack')).toBe(false);
			key(target, 'keyup', 'KeyJ');
			input.poll();
			expect(input.held('attack')).toBe(true);
		});

		it('sets the move axis ahead of the keys, normalised, and lets go at zero', () => {
			const { target, input } = setup();
			key(target, 'keydown', 'KeyA');
			input.poll();
			input.touch.move(0.3, -0.4);
			expect(input.move()).toEqual({ x: 0.3, y: -0.4 });
			input.touch.move(3, 4);
			expect(input.move().x).toBeCloseTo(0.6);
			expect(input.move().y).toBeCloseTo(0.8);
			input.touch.move(0, 0);
			expect(input.move()).toEqual({ x: -1, y: 0 });
		});

		it('becomes the device on the first touch and gives it back on a key or mouse press', () => {
			const { target, input, devices } = withDevices();
			touch(target, 'touchstart', 1, 1000);
			expect(input.device).toBe('touch');
			touch(target, 'touchend', 0, 1050);
			key(target, 'keydown', 'KeyW');
			expect(input.device).toBe('keyboard');
			touch(target, 'touchstart', 1, 5000);
			touch(target, 'touchend', 0, 5050);
			mouse(target, 'mousedown', 9000);
			expect(input.device).toBe('keyboard');
			expect(devices).toEqual(['touch', 'keyboard', 'touch', 'keyboard']);
		});

		it('becomes the device when a control presses or steers, and gives it back to a gamepad', () => {
			const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
			vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, axes: [0, 0], buttons }] });
			try {
				const { input, devices } = withDevices();
				input.touch.move(0, 0);
				input.touch.release('attack');
				expect(input.device).toBe('keyboard');
				input.touch.move(1, 0);
				expect(input.device).toBe('touch');
				buttons[0]!.pressed = true;
				input.poll();
				expect(input.device).toBe('gamepad');
				input.touch.press('attack');
				expect(devices).toEqual(['touch', 'gamepad', 'touch']);
			} finally {
				vi.unstubAllGlobals();
			}
		});

		it('takes the mouse events a browser makes of a tap for the touch, not a click', () => {
			const { target, input } = setup();
			touch(target, 'touchstart', 1, 1000);
			// A long press: the finger is still down.
			mouse(target, 'mousedown', 2500);
			touch(target, 'touchend', 0, 2600);
			mouse(target, 'mousemove', 2600, { clientX: 40, clientY: 40 });
			mouse(target, 'mousedown', 2900);
			mouse(target, 'mouseup', 2900);
			input.poll();
			expect(input.pressed('attack')).toBe(false);
			expect(input.device).toBe('touch');
			expect(input.pointer).toEqual({ x: 0, y: 0 });
			// A real click, well after the finger lifted.
			mouse(target, 'mousedown', 4000);
			input.poll();
			expect(input.pressedByMouse('attack')).toBe(true);
			expect(input.device).toBe('keyboard');
		});

		it('believes the browser where it says which mouse events came from a touch', () => {
			const { target, input } = setup();
			touch(target, 'touchstart', 1, 1000);
			touch(target, 'touchend', 0, 1050);
			// A mouse click right behind a tap on a touch-screen laptop.
			mouse(target, 'mousedown', 1100, { sourceCapabilities: { firesTouchEvents: false } });
			input.poll();
			expect(input.pressedByMouse('attack')).toBe(true);
			input.endStep();
			mouse(target, 'mouseup', 1150, { sourceCapabilities: { firesTouchEvents: false } });
			input.poll();
			mouse(target, 'mousedown', 9000, { sourceCapabilities: { firesTouchEvents: true } });
			input.poll();
			expect(input.pressed('attack')).toBe(false);
		});

		it('cancels a touch on the canvas, so the browser makes no click of it', () => {
			const target = new EventTarget();
			const canvas = new EventTarget();
			new Input(DEFAULT_BINDINGS, new EventBus()).attach(target as unknown as Window, canvas as unknown as HTMLElement);
			expect(touch(canvas, 'touchstart', 1).defaultPrevented).toBe(true);
			// Off the canvas a tap must still click: menus and HUD buttons.
			expect(touch(target, 'touchstart', 1).defaultPrevented).toBe(false);
		});

		it('releases everything touch holds when the last finger lifts, and leaves keys alone', () => {
			const { target, input } = setup();
			key(target, 'keydown', 'Space');
			touch(target, 'touchstart', 2);
			input.touch.press('attack', 1);
			input.touch.press('interact', 2);
			input.touch.move(1, 0);
			input.poll();
			input.nextStep();
			touch(target, 'touchend', 1);
			input.poll();
			expect(input.held('attack')).toBe(true);
			expect(input.move()).toEqual({ x: 1, y: 0 });
			touch(target, 'touchcancel', 0);
			input.poll();
			for (const action of ['attack', 'interact'] as const) {
				expect(input.held(action)).toBe(false);
				expect(input.released(action)).toBe(true);
			}
			expect(input.held('dash')).toBe(true);
			expect(input.move()).toEqual({ x: 0, y: 0 });
		});

		function pointer(target: EventTarget, type: 'pointerdown' | 'pointerup' | 'pointercancel', pointerId: number, at = 0, pointerType = 'touch'): void {
			const e = Object.assign(new Event(type), { pointerId, pointerType });
			Object.defineProperty(e, 'timeStamp', { value: at });
			target.dispatchEvent(e);
		}

		it('releases by the pointer events when the touchend is lost with a removed control', () => {
			const { target, input } = setup();
			touch(target, 'touchstart', 2, 1000);
			pointer(target, 'pointerdown', 5, 1000);
			pointer(target, 'pointerdown', 6, 1000);
			input.touch.press('attack', 5);
			input.touch.press('interact', 6);
			input.touch.move(1, 0);
			input.poll();
			input.nextStep();
			// One finger of two lifts: nothing lets go.
			pointer(target, 'pointerup', 6, 1500);
			input.poll();
			expect(input.held('interact')).toBe(true);
			expect(input.move()).toEqual({ x: 1, y: 0 });
			// The last one, with no touchend behind it.
			pointer(target, 'pointercancel', 5, 2000);
			input.poll();
			for (const action of ['attack', 'interact'] as const) {
				expect(input.held(action)).toBe(false);
				expect(input.released(action)).toBe(true);
			}
			expect(input.move()).toEqual({ x: 0, y: 0 });
			// No finger is taken to be down still: a real click, past the window, swings.
			mouse(target, 'mousedown', 4000);
			input.poll();
			expect(input.pressedByMouse('attack')).toBe(true);
		});

		it('leaves touch holds alone when a mouse or pen pointer lifts', () => {
			const { target, input } = setup();
			pointer(target, 'pointerdown', 5);
			input.touch.press('attack', 5);
			input.poll();
			pointer(target, 'pointerup', 1, 0, 'mouse');
			input.poll();
			expect(input.held('attack')).toBe(true);
		});

		it('takes a stick value that is not a number for letting go', () => {
			const { input } = setup();
			input.touch.move(1, 0);
			input.touch.move(NaN, 0.5);
			expect(input.move()).toEqual({ x: 0, y: 0 });
			input.touch.move(0.5, Infinity);
			expect(input.move()).toEqual({ x: 0, y: 0 });
		});

		it('releases a hold made and dropped inside one frame', () => {
			const { target, input } = setup();
			input.touch.press('cast', 7);
			touch(target, 'touchend', 0);
			input.poll();
			expect(input.pressed('cast')).toBe(true);
			input.nextStep();
			input.poll();
			expect(input.held('cast')).toBe(false);
		});

		it('releases the stick and every touch hold when the window loses focus', () => {
			const { target, input } = setup();
			input.touch.press('attack', 3);
			input.touch.move(0, -1);
			input.poll();
			input.nextStep();
			target.dispatchEvent(new Event('blur'));
			input.poll();
			expect(input.held('attack')).toBe(false);
			expect(input.released('attack')).toBe(true);
			expect(input.move()).toEqual({ x: 0, y: 0 });
		});

		it('stops listening on dispose', () => {
			const { target, input } = setup();
			input.dispose();
			touch(target, 'touchstart', 1);
			expect(input.device).toBe('keyboard');
		});
	});

	it('accepts injected actions for tests', () => {
		const { input } = setup();
		input.inject('interact', true);
		input.poll();
		expect(input.pressed('interact')).toBe(true);
	});

	describe('the device at boot (#426)', () => {
		const media = (...on: string[]) => (query: string) => on.includes(query);
		const PHONE = ['(pointer: coarse)', '(any-pointer: coarse)'];

		it('is touch where a finger is the only pointer', () => {
			expect(bootDevice(media(...PHONE))).toBe('touch');
		});

		it('is the keyboard on a desktop, and on a laptop whose touch screen sits beside a trackpad', () => {
			expect(bootDevice(media('(pointer: fine)', '(any-pointer: fine)', '(hover: hover)', '(any-hover: hover)'))).toBe('keyboard');
			expect(bootDevice(media('(pointer: fine)', '(any-pointer: fine)', '(any-pointer: coarse)', '(hover: hover)', '(any-hover: hover)'))).toBe('keyboard');
		});

		it('is the keyboard on a tablet with a mouse or a trackpad case attached', () => {
			expect(bootDevice(media(...PHONE, '(any-pointer: fine)', '(any-hover: hover)'))).toBe('keyboard');
			expect(bootDevice(media(...PHONE, '(any-hover: hover)'))).toBe('keyboard');
		});

		it('is read once on attach, without an input:device, and the first key still takes over', () => {
			const target = Object.assign(new EventTarget(), { matchMedia: (query: string) => ({ matches: PHONE.includes(query) }) });
			const bus = new EventBus<GameEvents>();
			const devices: string[] = [];
			bus.on('input:device', ({ device }) => devices.push(device));
			const input = new Input(DEFAULT_BINDINGS, bus);
			expect(input.device).toBe('keyboard');
			input.attach(target as unknown as Window, target as unknown as HTMLElement);
			expect(input.device).toBe('touch');
			expect(devices).toEqual([]);
			key(target, 'keydown', 'KeyW');
			expect(input.device).toBe('keyboard');
			expect(devices).toEqual(['keyboard']);
		});

		it('stays the keyboard where there is no matchMedia to ask', () => {
			expect(setup().input.device).toBe('keyboard');
		});
	});
});

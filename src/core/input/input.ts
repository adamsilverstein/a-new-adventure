import type { EventBus } from '../bus';
import type { GameEvents } from '../events';
import { ACTIONS, STICK_DEADZONE, type Action, type Bindings } from './bindings';

export interface Axis {
	x: number;
	/** Screen-up is negative y, matching the stick. Map to world -z for "away from camera". */
	y: number;
}

/**
 * Action-based input. Systems ask "is dash pressed?", never "is Space down?".
 *
 * Presses are counted from the key and mouse events between polls and handed
 * out one per fixed step: a tap shorter than a frame still reports `pressed`,
 * and two taps inside one frame report it on two steps running. At most two
 * presses wait per action. Call `nextStep()` after each fixed step.
 *
 * Gamepad buttons have no events and are read once per poll, so a button tap
 * shorter than a frame is missed and two taps inside one frame read as one hold.
 */
export class Input {
	/** Codes down as of the last poll. */
	private down = new Set<string>();
	/** Key and mouse button changes since the last poll, oldest first. */
	private changes: { code: string; isDown: boolean }[] = [];
	/** Presses not yet consumed by a step, oldest first; true when the press came from a mouse button. */
	private presses = new Map<Action, boolean[]>();
	private releasedLatch = new Set<Action>();
	private injected = new Set<Action>();
	private injectedMove: Axis | null = null;
	private prevPadButtons: boolean[] = [];
	/** Actions held by a gamepad button or an injected press at the last poll. */
	private prevPolled = new Set<Action>();
	private prevHeld = new Set<Action>();
	private stick: Axis = { x: 0, y: 0 };
	private detach: (() => void) | null = null;
	device: 'keyboard' | 'gamepad' = 'keyboard';
	/** Pointer position in normalised device coords (-1..1), for mouse aiming. */
	pointer = { x: 0, y: 0 };

	constructor(
		private bindings: Bindings,
		private readonly bus: EventBus<GameEvents>,
	) {}

	setBindings(bindings: Bindings): void {
		this.bindings = bindings;
	}

	private boundKey(code: string): boolean {
		return Object.values(this.bindings.keyboard).some((codes) => codes.includes(code));
	}

	attach(target: Window, canvas?: HTMLElement): void {
		const key = (e: KeyboardEvent, isDown: boolean) => {
			// A bound Tab (map) must not move focus mid-game; with focus in a menu, Tab still moves through it.
			if (e.code === 'Tab' && this.boundKey('Tab') && inGame(canvas)) e.preventDefault();
			if (e.repeat) return;
			this.setDevice('keyboard');
			this.changes.push({ code: e.code, isDown });
		};
		const kd = (e: KeyboardEvent) => key(e, true);
		const ku = (e: KeyboardEvent) => key(e, false);
		const md = (e: MouseEvent) => {
			// A bound middle click (cast) must not start the browser's autoscroll.
			if (e.button === 1 && this.boundKey('Mouse1')) e.preventDefault();
			this.setDevice('keyboard');
			this.changes.push({ code: `Mouse${e.button}`, isDown: true });
		};
		const mu = (e: MouseEvent) => this.changes.push({ code: `Mouse${e.button}`, isDown: false });
		const mm = (e: MouseEvent) => {
			const el = canvas ?? document.body;
			const r = el.getBoundingClientRect();
			this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
			this.pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
		};
		const blur = () => {
			const held = new Set(this.down);
			for (const { code, isDown } of this.changes) {
				if (isDown) held.add(code);
				else held.delete(code);
			}
			for (const code of held) this.changes.push({ code, isDown: false });
		};
		target.addEventListener('keydown', kd);
		target.addEventListener('keyup', ku);
		(canvas ?? target).addEventListener('mousedown', md as EventListener);
		target.addEventListener('mouseup', mu);
		target.addEventListener('mousemove', mm);
		target.addEventListener('blur', blur);
		this.detach = () => {
			target.removeEventListener('keydown', kd);
			target.removeEventListener('keyup', ku);
			(canvas ?? target).removeEventListener('mousedown', md as EventListener);
			target.removeEventListener('mouseup', mu);
			target.removeEventListener('mousemove', mm);
			target.removeEventListener('blur', blur);
		};
	}

	dispose(): void {
		this.detach?.();
	}

	/** Polls gamepads and counts the presses since the last poll. Called by core once per animation frame. */
	poll(): void {
		const pad = this.firstPad();
		const padButtons = pad ? pad.buttons.map((b) => b.pressed) : [];
		if (pad) {
			const [ax = 0, ay = 0] = pad.axes;
			const mag = Math.hypot(ax, ay);
			this.stick = mag > STICK_DEADZONE ? { x: ax, y: ay } : { x: 0, y: 0 };
			if (mag > STICK_DEADZONE || padButtons.some((p, i) => p && !this.prevPadButtons[i])) {
				this.setDevice('gamepad');
			}
		} else {
			this.stick = { x: 0, y: 0 };
		}
		this.prevPadButtons = padButtons;

		for (const action of ACTIONS) {
			const codes = this.bindings.keyboard[action];
			const keys = new Set(codes.filter((code) => this.down.has(code)));
			const polledBefore = this.prevPolled.has(action);
			let on = polledBefore || keys.size > 0;
			let pressed = false;
			const press = (byMouse: boolean) => {
				pressed = true;
				const queue = this.presses.get(action);
				if (!queue) this.presses.set(action, [byMouse]);
				else if (queue.length < MAX_WAITING_PRESSES) queue.push(byMouse);
			};
			for (const { code, isDown } of this.changes) {
				if (!codes.includes(code)) continue;
				if (isDown) keys.add(code);
				else keys.delete(code);
				const next = polledBefore || keys.size > 0;
				if (next && !on) press(code.startsWith('Mouse'));
				on = next;
			}
			const polled = this.injected.has(action) || this.bindings.gamepad[action].some((i) => padButtons[i]);
			if (polled) this.prevPolled.add(action);
			else this.prevPolled.delete(action);
			const end = polled || keys.size > 0;
			// A key tapped and a pad button newly down in one frame are two presses.
			if (end && !on) press(false);

			// A tap that ended before this poll still reads as held until the next one.
			const held = end || pressed;
			if (!held && this.prevHeld.has(action)) this.releasedLatch.add(action);
			if (held) this.prevHeld.add(action);
			else this.prevHeld.delete(action);
		}
		for (const { code, isDown } of this.changes) {
			if (isDown) this.down.add(code);
			else this.down.delete(code);
		}
		this.changes.length = 0;
	}

	/** Consumes one press per action and the released edges, once a fixed step has read them. */
	nextStep(): void {
		for (const [action, queue] of this.presses) {
			queue.shift();
			if (queue.length === 0) this.presses.delete(action);
		}
		this.releasedLatch.clear();
	}

	/** Drops every waiting press and released edge, e.g. a menu's presses before play resumes; with `actions`, only theirs. */
	endStep(actions?: readonly Action[]): void {
		if (!actions) {
			this.presses.clear();
			this.releasedLatch.clear();
			return;
		}
		for (const action of actions) {
			this.presses.delete(action);
			this.releasedLatch.delete(action);
		}
	}

	held(action: Action): boolean {
		return this.prevHeld.has(action);
	}

	pressed(action: Action): boolean {
		return this.presses.has(action);
	}

	/** True when this step's press of `action` came from a mouse button, e.g. a click attack that should aim at the cursor. */
	pressedByMouse(action: Action): boolean {
		return this.presses.get(action)?.[0] === true;
	}

	released(action: Action): boolean {
		return this.releasedLatch.has(action);
	}

	/** Movement axis, length <= 1. */
	move(): Axis {
		if (this.injectedMove) return this.injectedMove;
		let x = this.stick.x;
		let y = this.stick.y;
		if (x === 0 && y === 0) {
			x = (this.held('moveRight') ? 1 : 0) - (this.held('moveLeft') ? 1 : 0);
			y = (this.held('moveDown') ? 1 : 0) - (this.held('moveUp') ? 1 : 0);
		}
		const len = Math.hypot(x, y);
		return len > 1 ? { x: x / len, y: y / len } : { x, y };
	}

	/** Test hook: hold or release an action as if a key were pressed. */
	inject(action: Action, isDown: boolean): void {
		if (isDown) this.injected.add(action);
		else this.injected.delete(action);
	}

	/** Test hook: force the movement axis; pass null to release. */
	injectMove(axis: Axis | null): void {
		this.injectedMove = axis;
	}

	private firstPad(): Gamepad | null {
		if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
		for (const pad of navigator.getGamepads()) if (pad && pad.connected) return pad;
		return null;
	}

	private setDevice(device: 'keyboard' | 'gamepad'): void {
		if (this.device === device) return;
		this.device = device;
		this.bus.emit('input:device', { device });
	}

	/** Gamepad rumble, if supported. Juice calls this; respects nothing itself. */
	rumble(strong: number, weak: number, durationMs: number): void {
		const pad = this.firstPad() as (Gamepad & { vibrationActuator?: GamepadHapticActuator }) | null;
		const actuator = pad?.vibrationActuator as
			| (GamepadHapticActuator & {
					playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
			  })
			| undefined;
		void actuator?.playEffect?.('dual-rumble', {
			duration: durationMs,
			strongMagnitude: strong,
			weakMagnitude: weak,
		});
	}
}

/**
 * Presses that can wait per action. Two keeps a double tap; more would play out as a burst,
 * one step apart, after a hit-stop or a long frame.
 */
const MAX_WAITING_PRESSES = 2;

/** True when focus is on the page itself or the canvas, not in a menu. */
function inGame(canvas: HTMLElement | undefined): boolean {
	if (typeof document === 'undefined') return true;
	const active = document.activeElement;
	return !active || active === document.body || active === canvas;
}

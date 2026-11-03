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
 * Edges are latched between fixed steps: a tap shorter than one step still
 * reports `pressed` on the next step. Call `endStep()` after each fixed step.
 */
export class Input {
	private down = new Set<string>();
	/** Codes pressed since the last poll, so a press and release inside one frame still counts. */
	private tapped = new Set<string>();
	private pressedLatch = new Set<Action>();
	/** Actions whose latched press came from a mouse button. */
	private mouseLatch = new Set<Action>();
	private releasedLatch = new Set<Action>();
	private injected = new Set<Action>();
	private injectedMove: Axis | null = null;
	private prevPadButtons: boolean[] = [];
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
			if (isDown) {
				this.down.add(e.code);
				this.tapped.add(e.code);
			}
			else this.down.delete(e.code);
		};
		const kd = (e: KeyboardEvent) => key(e, true);
		const ku = (e: KeyboardEvent) => key(e, false);
		const md = (e: MouseEvent) => {
			// A bound middle click (cast) must not start the browser's autoscroll.
			if (e.button === 1 && this.boundKey('Mouse1')) e.preventDefault();
			this.setDevice('keyboard');
			this.down.add(`Mouse${e.button}`);
			this.tapped.add(`Mouse${e.button}`);
		};
		const mu = (e: MouseEvent) => this.down.delete(`Mouse${e.button}`);
		const mm = (e: MouseEvent) => {
			const el = canvas ?? document.body;
			const r = el.getBoundingClientRect();
			this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
			this.pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
		};
		const blur = () => this.down.clear();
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

	/** Poll gamepads and latch edges. Called by core once per animation frame. */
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
			const held = this.isHeldRaw(action, padButtons);
			const was = this.prevHeld.has(action);
			if (held && !was) {
				this.pressedLatch.add(action);
				if (this.isHeldByMouse(action)) this.mouseLatch.add(action);
			}
			if (!held && was) this.releasedLatch.add(action);
			if (held) this.prevHeld.add(action);
			else this.prevHeld.delete(action);
		}
		this.tapped.clear();
	}

	/** Clear latched edges once a fixed step has consumed them; with `actions`, only theirs. */
	endStep(actions?: readonly Action[]): void {
		if (!actions) {
			this.pressedLatch.clear();
			this.mouseLatch.clear();
			this.releasedLatch.clear();
			return;
		}
		for (const action of actions) {
			this.pressedLatch.delete(action);
			this.mouseLatch.delete(action);
			this.releasedLatch.delete(action);
		}
	}

	held(action: Action): boolean {
		return this.prevHeld.has(action);
	}

	pressed(action: Action): boolean {
		return this.pressedLatch.has(action);
	}

	/** True when this step's press of `action` came from a mouse button, e.g. a click attack that should aim at the cursor. */
	pressedByMouse(action: Action): boolean {
		return this.mouseLatch.has(action);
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

	private isHeldRaw(action: Action, padButtons: boolean[]): boolean {
		if (this.injected.has(action)) return true;
		if (this.bindings.keyboard[action].some((code) => this.down.has(code) || this.tapped.has(code))) return true;
		return this.bindings.gamepad[action].some((i) => padButtons[i]);
	}

	private isHeldByMouse(action: Action): boolean {
		return this.bindings.keyboard[action].some((code) => code.startsWith('Mouse') && (this.down.has(code) || this.tapped.has(code)));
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

/** True when focus is on the page itself or the canvas, not in a menu. */
function inGame(canvas: HTMLElement | undefined): boolean {
	if (typeof document === 'undefined') return true;
	const active = document.activeElement;
	return !active || active === document.body || active === canvas;
}

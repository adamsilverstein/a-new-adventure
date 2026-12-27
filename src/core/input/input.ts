import type { EventBus } from '../bus';
import type { GameEvents } from '../events';
import { ACTIONS, STICK_DEADZONE, type Action, type Bindings } from './bindings';

export interface Axis {
	x: number;
	/** Screen-up is negative y, matching the stick. Map to world -z for "away from camera". */
	y: number;
}

/** What the player last used. `touch` has no bindings: its layout is fixed. */
export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

/**
 * The device before any input (#426): `touch` where a finger is all there is, so a phone opens with its
 * on-screen controls and touch hints. `matches` is the window's `matchMedia`. A mouse, a trackpad or anything
 * that hovers keeps the keyboard, so a laptop with a touch screen starts as it always did.
 */
export function bootDevice(matches: (query: string) => boolean): InputDevice {
	return matches('(pointer: coarse)') && !matches('(any-pointer: fine)') && !matches('(any-hover: hover)') ? 'touch' : 'keyboard';
}

/**
 * The way in for on-screen controls (#423): `ctx.input.touch`. A press goes through the same queue as a key,
 * so it has a key's edges: a tap shorter than a frame still reports `pressed`, and two taps inside one frame
 * report it on two steps. Using it makes `touch` the device.
 *
 * Call it from a control's own pointer events; nothing here listens for them:
 *
 *     button.addEventListener('pointerdown', (e) => ctx.input.touch.press('attack', e.pointerId, e.timeStamp));
 *     button.addEventListener('pointerup', (e) => ctx.input.touch.release('attack', e.pointerId));
 *     button.addEventListener('pointercancel', (e) => ctx.input.touch.release('attack', e.pointerId));
 *
 * `Input` releases everything itself when the last finger lifts or the window loses focus, so a control
 * hidden or removed under a finger can't leave an action held.
 */
export interface TouchSource {
	/**
	 * Sets the stick, screen-up negative y as on a gamepad; `move()` prefers it to the pad and the keys.
	 * Length over 1 is normalised. The control applies its own dead zone; (0, 0) lets go, and so does a value that is not a number.
	 */
	move(x: number, y: number): void;
	/**
	 * Holds `action` until `release`. `id` tells apart two fingers holding one action (pass the pointer id):
	 * the action stays held until each has let go, and a second finger landing on a held action is not a new press.
	 * `at` is the event's `timeStamp`, for `pressGap`; without it the press counts from the frame that reads it.
	 */
	press(action: Action, id?: number, at?: number): void;
	release(action: Action, id?: number): void;
	/** A press and release at once, for a control with nothing to hold (tap to skip a card). */
	tap(action: Action, at?: number): void;
	/** Lets go of the stick and every action touch holds; each reports `released`. */
	releaseAll(): void;
}

/**
 * Action-based input. Systems ask "is dash pressed?", never "is Space down?".
 *
 * Presses are counted from the key and mouse events between polls and handed
 * out one per fixed step: a tap shorter than a frame still reports `pressed`,
 * and two taps inside one frame report it on two steps running. At most two
 * presses wait per action. Call `nextStep()` after each fixed step. Touch presses (`touch`) take the same path.
 *
 * Gamepad buttons have no events and are read once per poll, so a button tap
 * shorter than a frame is missed and two taps inside one frame read as one hold.
 */
export class Input {
	/** Codes down as of the last poll. */
	private down = new Set<string>();
	/** Key and mouse button changes since the last poll, oldest first; `at` is a press's `Event.timeStamp`. */
	private changes: { code: string; isDown: boolean; at?: number }[] = [];
	/** Presses not yet consumed by a step, oldest first; true when the press came from a mouse button. */
	private presses = new Map<Action, boolean[]>();
	/** Actions newly pressed between the last two polls. */
	private fresh = new Set<Action>();
	private releasedLatch = new Set<Action>();
	/** Real seconds polled so far, and the frame time of the last poll that had one, in ms. */
	private clock = 0;
	private lastNow: number | null = null;
	/** Per action: when its last press came, how much sooner it may have come, and how long after the one before. */
	private rhythm = new Map<Action, { at: number; early: number; gap: number }>();
	private injected = new Set<Action>();
	private injectedMove: Axis | null = null;
	private prevPadButtons: boolean[] = [];
	/** Actions held by a gamepad button or an injected press at the last poll. */
	private prevPolled = new Set<Action>();
	private prevHeld = new Set<Action>();
	/** Actions still down at the last poll: `prevHeld` without the taps that ended before it. */
	private stillDown = new Set<Action>();
	private stick: Axis = { x: 0, y: 0 };
	private touchStick: Axis = { x: 0, y: 0 };
	/** Fingers on the screen as of the last touch event, and when that was (`Event.timeStamp`). */
	private touching = false;
	private lastTouchAt = -Infinity;
	/** Touch pointers down, by pointer id. */
	private fingers = new Set<number>();
	private detach: (() => void) | null = null;
	device: InputDevice = 'keyboard';
	/** On-screen controls press actions and set the stick through this. */
	readonly touch: TouchSource = {
		move: (x, y) => {
			if (!Number.isFinite(x) || !Number.isFinite(y)) x = y = 0;
			this.touchStick = { x, y };
			if (x !== 0 || y !== 0) this.setDevice('touch');
		},
		press: (action, id = 0, at) => {
			this.setDevice('touch');
			this.changes.push({ code: touchCode(action, id), isDown: true, at });
		},
		release: (action, id = 0) => {
			this.changes.push({ code: touchCode(action, id), isDown: false });
		},
		tap: (action, at) => {
			this.touch.press(action, TAP_ID, at);
			this.touch.release(action, TAP_ID);
		},
		releaseAll: () => {
			this.touchStick = { x: 0, y: 0 };
			this.releaseHeld((code) => code.startsWith(TOUCH_PREFIX));
		},
	};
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

	/** Off behind the title, where Tab moves between its buttons wherever the focus is. */
	keepsTab = true;

	attach(target: Window, canvas?: HTMLElement): void {
		// Before any system reads it, and with no `input:device`: nothing has changed yet.
		if (typeof target.matchMedia === 'function') this.device = bootDevice((query) => target.matchMedia(query).matches);
		const key = (e: KeyboardEvent, isDown: boolean) => {
			// A bound Tab (map) must not move focus mid-game; with focus in a menu, Tab still moves through it.
			if (e.code === 'Tab' && this.keepsTab && this.boundKey('Tab') && inGame(canvas)) e.preventDefault();
			if (e.repeat) return;
			this.setDevice('keyboard');
			this.changes.push({ code: e.code, isDown, at: e.timeStamp });
		};
		const kd = (e: KeyboardEvent) => key(e, true);
		const ku = (e: KeyboardEvent) => key(e, false);
		const md = (e: MouseEvent) => {
			if (this.fromTouch(e)) return;
			// A bound middle click (cast) must not start the browser's autoscroll.
			if (e.button === 1 && this.boundKey('Mouse1')) e.preventDefault();
			this.setDevice('keyboard');
			this.changes.push({ code: `Mouse${e.button}`, isDown: true, at: e.timeStamp });
		};
		const mu = (e: MouseEvent) => this.changes.push({ code: `Mouse${e.button}`, isDown: false });
		const mm = (e: MouseEvent) => {
			if (this.fromTouch(e)) return;
			const el = canvas ?? document.body;
			const r = el.getBoundingClientRect();
			this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
			this.pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
		};
		const blur = () => {
			this.touchStick = { x: 0, y: 0 };
			this.releaseHeld(() => true);
		};
		// A control that never saw its finger lift (hidden, removed, or covered by a menu) must not stay held.
		const lifted = () => {
			this.touching = false;
			this.fingers.clear();
			this.touch.releaseAll();
		};
		const touched = (e: TouchEvent) => {
			this.lastTouchAt = e.timeStamp;
			this.touching = e.touches.length > 0;
			if (e.type === 'touchstart') this.setDevice('touch');
			else if (!this.touching) lifted();
		};
		// A touchend goes to the element the touch began on and is lost with it if that element has left the
		// page. The pointer events still arrive, so the fingers are counted from them as well.
		const finger = (e: PointerEvent) => {
			if (e.pointerType !== 'touch') return;
			this.lastTouchAt = e.timeStamp;
			if (e.type === 'pointerdown') {
				this.fingers.add(e.pointerId);
				this.touching = true;
				return;
			}
			this.fingers.delete(e.pointerId);
			if (this.fingers.size === 0) lifted();
		};
		// Cancelling the touch keeps the browser from making a mouse click of a tap on the play field, where
		// `Mouse0` would swing. Only on the canvas: taps on menus and HUD buttons must still click.
		const noClick = (e: TouchEvent) => {
			if (e.cancelable) e.preventDefault();
		};
		const seen = { capture: true, passive: true };
		for (const type of TOUCH_EVENTS) target.addEventListener(type, touched as EventListener, seen);
		for (const type of FINGER_EVENTS) target.addEventListener(type, finger as EventListener, seen);
		canvas?.addEventListener('touchstart', noClick, { passive: false });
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
			for (const type of TOUCH_EVENTS) target.removeEventListener(type, touched as EventListener, seen);
			for (const type of FINGER_EVENTS) target.removeEventListener(type, finger as EventListener, seen);
			canvas?.removeEventListener('touchstart', noClick);
		};
	}

	dispose(): void {
		this.detach?.();
	}

	/** Queues a release for every code held as of now that `which` picks. */
	private releaseHeld(which: (code: string) => boolean): void {
		const held = new Set(this.down);
		for (const { code, isDown } of this.changes) {
			if (isDown) held.add(code);
			else held.delete(code);
		}
		for (const code of held) if (which(code)) this.changes.push({ code, isDown: false });
	}

	/**
	 * True for the mouse events a browser makes up after a touch. Chromium says so on the event. Elsewhere,
	 * and for a tap off the canvas, any mouse event with a finger down or just lifted is taken for one.
	 * Public for a system that listens for mouse buttons itself (settings/'s rebinding).
	 */
	fromTouch(e: MouseEvent): boolean {
		const source = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents: boolean } | null }).sourceCapabilities;
		if (source) return source.firesTouchEvents;
		return this.touching || e.timeStamp - this.lastTouchAt < TOUCH_MOUSE_MS;
	}

	/**
	 * Polls gamepads and counts the presses since the last poll, `realSeconds` ago. Called by core once per animation
	 * frame, with the frame's own time `now` in ms, on the same clock as `Event.timeStamp`. Hand-stepped frames have none.
	 */
	poll(realSeconds = 0, now?: number): void {
		// The game caps a long frame. A player's rhythm runs on through it.
		const frame = now !== undefined && this.lastNow !== null ? Math.max(0, now - this.lastNow) / 1000 : realSeconds;
		this.clock += frame;
		if (now !== undefined) this.lastNow = now;
		/** When a press came, on `clock`, or null for a time that can't be right: made up by a test, or from another clock. */
		const dated = (at: number | undefined): number | null => {
			if (now === undefined || !at) return null;
			const ago = (now - at) / 1000;
			return ago > -STRAY_SECONDS && ago < frame + STRAY_SECONDS ? this.clock - ago : null;
		};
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

		this.fresh.clear();
		for (const action of ACTIONS) {
			const codes = this.bindings.keyboard[action];
			const touch = touchCode(action, '');
			const mine = (code: string) => codes.includes(code) || code.startsWith(touch);
			const keys = new Set([...this.down].filter(mine));
			const polledBefore = this.prevPolled.has(action);
			let on = polledBefore || keys.size > 0;
			let pressed = false;
			const press = (byMouse: boolean, stamp?: number) => {
				pressed = true;
				this.fresh.add(action);
				const known = dated(stamp);
				const at = known ?? this.clock;
				const last = this.rhythm.get(action);
				this.rhythm.set(action, { at, early: known === null ? frame : 0, gap: last ? Math.max(0, at - last.at + last.early) : Infinity });
				const queue = this.presses.get(action);
				if (!queue) this.presses.set(action, [byMouse]);
				else if (queue.length < MAX_WAITING_PRESSES) queue.push(byMouse);
			};
			for (const { code, isDown, at } of this.changes) {
				if (!mine(code)) continue;
				if (isDown) keys.add(code);
				else keys.delete(code);
				const next = polledBefore || keys.size > 0;
				if (next && !on) press(code.startsWith('Mouse'), at);
				on = next;
			}
			const polled = this.injected.has(action) || this.bindings.gamepad[action].some((i) => padButtons[i]);
			if (polled) this.prevPolled.add(action);
			else this.prevPolled.delete(action);
			const end = polled || keys.size > 0;
			// A key tapped and a pad button newly down in one frame are two presses.
			if (end && !on) press(false);

			// A tap that ended before this poll still reads as held until the next one.
			if (end) this.stillDown.add(action);
			else this.stillDown.delete(action);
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

	/**
	 * Real seconds `action` has been down without a break, as of the last poll; 0 when it is up, or once its release has
	 * come, read or not. By the press's own time, as `pressGap`; a gamepad's counts from the frame that read it.
	 */
	heldSeconds(action: Action): number {
		const last = this.rhythm.get(action);
		if (!last || !this.stillDown.has(action)) return 0;
		const codes = this.bindings.keyboard[action];
		const touch = touchCode(action, '');
		if (this.changes.some(({ code, isDown }) => !isDown && (codes.includes(code) || code.startsWith(touch)))) return 0;
		return this.clock - last.at;
	}

	pressed(action: Action): boolean {
		return this.presses.has(action);
	}

	/**
	 * True for the one frame that read a new press of `action`, whether or not a step has consumed it: for a
	 * system's `frame`. Unlike a change in `held`, it sees a key let go and pressed again between two frames.
	 */
	pressedThisFrame(action: Action): boolean {
		return this.fresh.has(action);
	}

	/**
	 * Real seconds between the last two presses of `action`: how fast the player is pressing, through pauses and at any
	 * game speed. Keys, mouse and touch go by their events' own times, so a slow frame doesn't bring two presses closer.
	 * A gamepad button is only seen when a frame reads it, so this is the longest the gap can have been: a frame more.
	 */
	pressGap(action: Action): number {
		return this.rhythm.get(action)?.gap ?? Infinity;
	}

	/** Whether a mouse button is among what holds `action`, as of the last poll. */
	heldByMouse(action: Action): boolean {
		return this.bindings.keyboard[action].some((code) => code.startsWith('Mouse') && this.down.has(code));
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
		let { x, y } = this.touchStick;
		if (x === 0 && y === 0) ({ x, y } = this.stick);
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

	private setDevice(device: InputDevice): void {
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

/** How far outside its frame an event's time may lie and still be believed. A late frame's own time can be behind its events'. */
const STRAY_SECONDS = 1;

const TOUCH_EVENTS = ['touchstart', 'touchend', 'touchcancel'] as const;
const FINGER_EVENTS = ['pointerdown', 'pointerup', 'pointercancel'] as const;

/** How long after a touch a mouse event is still taken for the browser's copy of it. Safari sends its copy up to 350 ms late. */
const TOUCH_MOUSE_MS = 700;

const TOUCH_PREFIX = 'Touch:';
/** The id `tap()` holds its action under, clear of any pointer id. */
const TAP_ID = -1;

/** A touch hold's code in the key queue, beside `KeyJ` and `Mouse0`; with `id` empty, the prefix of every hold of `action`. */
function touchCode(action: Action, id: number | ''): string {
	return `${TOUCH_PREFIX}${action}:${id}`;
}

/** True when focus is on the page itself or the canvas, not in a menu. */
function inGame(canvas: HTMLElement | undefined): boolean {
	if (typeof document === 'undefined') return true;
	const active = document.activeElement;
	return !active || active === document.body || active === canvas;
}

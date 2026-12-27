import { STICK_DEADZONE, type Action } from '@core/input/bindings';
import type { InputDevice, TouchSource } from '@core/input/input';

export interface Point {
	x: number;
	y: number;
}

/** The stick's reach in px: the thumb's travel from the base to full tilt. Grows with the screen, within a thumb's range. */
export function stickRadius(width: number, height: number): number {
	return Math.min(64, Math.max(40, Math.min(width, height) * 0.13));
}

/**
 * The axis for a thumb `dx, dy` px from the stick's base, as a pad's left stick gives it: nothing
 * inside the dead zone, the raw tilt past it, and length 1 at the rim and beyond.
 */
export function stickVector(dx: number, dy: number, radius: number, deadZone = STICK_DEADZONE): Point {
	const x = dx / radius;
	const y = dy / radius;
	const length = Math.hypot(x, y);
	if (!(length > deadZone)) return { x: 0, y: 0 };
	return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

/** Where the knob is drawn: under the thumb, held at the rim. */
export function knobOffset(dx: number, dy: number, radius: number): Point {
	const length = Math.hypot(dx, dy);
	return length > radius ? { x: (dx / length) * radius, y: (dy / length) * radius } : { x: dx, y: dy };
}

/** The resting stick shows (#572): the controls are up, no thumb is on the stick, and none has moved it yet. */
export function restShown(shown: boolean, thumbDown: boolean, moved: boolean): boolean {
	return shown && !thumbDown && !moved;
}

/** True where a thumb starts the stick: the left half of the screen. */
export function inStickZone(x: number, width: number): boolean {
	return x < width / 2;
}

/** The floating stick: one finger owns it from where it lands until it lifts. Other fingers leave it alone. */
export class Stick {
	/** The pointer steering, or null with no thumb down. */
	id: number | null = null;
	base: Point = { x: 0, y: 0 };
	knob: Point = { x: 0, y: 0 };
	axis: Point = { x: 0, y: 0 };
	/** The reach in px it was given when the thumb landed. */
	radius = 1;

	/** A finger lands. False when another finger already has the stick. */
	begin(id: number, base: Point, radius: number): boolean {
		if (this.id !== null) return false;
		this.id = id;
		this.base = base;
		this.radius = radius;
		this.knob = { x: 0, y: 0 };
		this.axis = { x: 0, y: 0 };
		return true;
	}

	/** The steering finger moved to `x, y`. Null for any other finger. */
	move(id: number, x: number, y: number): Point | null {
		if (id !== this.id) return null;
		const dx = x - this.base.x;
		const dy = y - this.base.y;
		this.knob = knobOffset(dx, dy, this.radius);
		this.axis = stickVector(dx, dy, this.radius);
		return this.axis;
	}

	/** The finger lifted, or with no `id` whoever has the stick lets go. True when that let go of the stick. */
	end(id?: number): boolean {
		if (this.id === null || (id !== undefined && id !== this.id)) return false;
		this.id = null;
		this.knob = { x: 0, y: 0 };
		this.axis = { x: 0, y: 0 };
		return true;
	}
}

/**
 * The fingers on each button. A press is passed on with its pointer id, so two fingers on one
 * button hold it until both lift, and each finger is released once however many of pointerup,
 * pointercancel and lostpointercapture arrive for it.
 */
export class Holds {
	private readonly down = new Map<Action, Set<number>>();

	constructor(private readonly touch: Pick<TouchSource, 'press' | 'release'>) {}

	press(action: Action, id: number, at?: number): void {
		let ids = this.down.get(action);
		if (!ids) this.down.set(action, (ids = new Set()));
		if (ids.has(id)) return;
		ids.add(id);
		this.touch.press(action, id, at);
	}

	release(action: Action, id: number): void {
		if (this.down.get(action)?.delete(id)) this.touch.release(action, id);
	}

	/** Lets go of every finger on `action`, or on every button: a button hidden under a finger must not stay held. */
	drop(action?: Action): void {
		for (const [held, ids] of this.down) {
			if (action !== undefined && held !== action) continue;
			for (const id of ids) this.touch.release(held, id);
			ids.clear();
		}
	}

	held(action: Action): boolean {
		return (this.down.get(action)?.size ?? 0) > 0;
	}
}

interface Spot {
	position(): { x: number; z: number };
	radius: number;
	enabled(): boolean;
}

/** True with something to use in reach: an enabled interactable whose radius covers the heir on the XZ plane, the test player/ makes. */
export function inReach(items: readonly Spot[], at: { x: number; z: number }): boolean {
	return items.some((item) => {
		if (!item.enabled()) return false;
		const p = item.position();
		return Math.hypot(p.x - at.x, p.z - at.z) <= item.radius;
	});
}

/** Share of a cooldown still to run, 1 just after a cast down to 0 when ready. */
export function cooldownLeft(now: number, endsAt: number, durationSeconds: number): number {
	if (durationSeconds <= 0 || now >= endsAt) return 0;
	return Math.min(1, (endsAt - now) / durationSeconds);
}

export interface PlayState {
	/** The pause menu or the newer-save notice holds the game. */
	paused: boolean;
	/** A generation card is up. */
	card: boolean;
	cinematic: boolean;
	/** The heir takes input: false when fallen, and behind the Continue prompt. */
	controllable: boolean;
}

/** The heir is in the player's hands: the stick may start. */
export function inPlay({ paused, card, cinematic, controllable }: PlayState): boolean {
	return controllable && !paused && !card && !cinematic;
}

/** The controls are on screen: in play, and touch is what the player last used. */
export function controlsShown(device: InputDevice, state: PlayState): boolean {
	return device === 'touch' && inPlay(state);
}

/** A card or a cinematic has the screen, with no menu over it: a tap on the field is the Interact press that passes it. */
export function tapPasses({ paused, card, cinematic }: PlayState): boolean {
	return !paused && (card || cinematic);
}

/**
 * Fingers that landed on the field while a card or a cinematic had the screen. Only such a finger's
 * lift is a tap: a thumb already down when the card came up (#207) lifts without passing it.
 */
export class FieldTaps {
	private readonly down = new Set<number>();

	land(id: number): void {
		this.down.add(id);
	}

	/** The finger lifted. True when it landed here, so this was a whole tap. */
	lift(id: number): boolean {
		return this.down.delete(id);
	}

	/** Forgets one finger (its touch was cancelled), or with no `id` all of them: the card or cinematic is over. */
	forget(id?: number): void {
		if (id === undefined) this.down.clear();
		else this.down.delete(id);
	}
}

/** A click that no pointer made (a screen reader's, or Enter on a focused button) comes this long after the last pointer event, or with none before it. */
const POINTER_CLICK_MS = 1000;

/** True for a click that did not come from a finger or mouse already handled as a press. */
export function clickWithoutPointer(clickAt: number, lastPointerAt: number): boolean {
	return clickAt - lastPointerAt > POINTER_CLICK_MS;
}

import type { Input } from '@core/input/input';

/** Seconds from one swing to the next while attack is held. Past the combo window, so each is the combo's first. */
export const HOLD_EVERY = 0.6;

/**
 * Attack held down: a steady swing for a thumb that rests on the button. Pressing in rhythm stays stronger, since
 * only presses reach the finisher. A press the heir acted on starts it, so a button still down from a menu or a
 * card doesn't.
 */
export class HeldAttack {
	private on = false;
	/** The hold is on a mouse button, so its swings aim at the pointer as clicks do. */
	byMouse = false;

	/** Ends it until the next press: the heir was hit, dashed or lost control. */
	stop(): void {
		this.on = false;
	}

	/** Once a step in play, `sinceSwing` seconds after the last swing: true when it is time for another. */
	step(input: Pick<Input, 'pressed' | 'pressedByMouse' | 'held'>, sinceSwing: number): boolean {
		if (input.pressed('attack')) {
			this.on = true;
			this.byMouse = input.pressedByMouse('attack');
			return false;
		}
		if (!input.held('attack')) this.on = false;
		return this.on && sinceSwing >= HOLD_EVERY;
	}
}

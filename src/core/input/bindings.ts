/**
 * Actions and their default bindings. Owner: #2 (player). Remapping UI (#8)
 * writes overrides through `settings.set({ bindings })`, never by editing this file.
 */

/** Digital actions. Movement is an axis built from the four move* actions plus the left stick. */
export const ACTIONS = [
	'moveUp',
	'moveDown',
	'moveLeft',
	'moveRight',
	'dash',
	'attack',
	'interact',
	'pause',
] as const;

export type Action = (typeof ACTIONS)[number];

export interface Bindings {
	/** KeyboardEvent.code values, plus `Mouse0`, `Mouse1`, `Mouse2` for mouse buttons. */
	keyboard: Record<Action, string[]>;
	/** Standard-mapping Gamepad button indices (0 = A / Cross). */
	gamepad: Record<Action, number[]>;
}

export const DEFAULT_BINDINGS: Bindings = {
	keyboard: {
		moveUp: ['KeyW', 'ArrowUp'],
		moveDown: ['KeyS', 'ArrowDown'],
		moveLeft: ['KeyA', 'ArrowLeft'],
		moveRight: ['KeyD', 'ArrowRight'],
		dash: ['Space', 'ShiftLeft'],
		attack: ['Mouse0', 'KeyJ'],
		interact: ['KeyE', 'KeyK'],
		pause: ['Escape', 'KeyP'],
	},
	gamepad: {
		moveUp: [12],
		moveDown: [13],
		moveLeft: [14],
		moveRight: [15],
		dash: [0, 7],
		attack: [2, 5],
		interact: [3],
		pause: [9],
	},
};

/** Left-stick deadzone. */
export const STICK_DEADZONE = 0.2;

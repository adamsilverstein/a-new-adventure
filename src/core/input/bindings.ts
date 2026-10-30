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
	'cast',
	'map',
] as const;

export type Action = (typeof ACTIONS)[number];

export interface Bindings {
	/** KeyboardEvent.code values, plus `Mouse0`, `Mouse1`, `Mouse2` for mouse buttons. */
	keyboard: Record<Action, string[]>;
	/** Standard-mapping Gamepad button indices (0 = A / Cross). */
	gamepad: Record<Action, number[]>;
}

/**
 * Gamepad first: A (or RT) dashes, X (or RB) attacks, Y (or B) interacts, the
 * shape Hades and Steam Deck players expect. Keyboard covers both hand
 * positions: WASD with mouse aim (left click attack, right click dash) or J/K/L,
 * and arrows with Z/X/C. Cast is LB, Q/V or middle click; the map is Back/Select, M or Tab.
 */
export const DEFAULT_BINDINGS: Bindings = {
	keyboard: {
		moveUp: ['KeyW', 'ArrowUp'],
		moveDown: ['KeyS', 'ArrowDown'],
		moveLeft: ['KeyA', 'ArrowLeft'],
		moveRight: ['KeyD', 'ArrowRight'],
		dash: ['Space', 'ShiftLeft', 'Mouse2', 'KeyL', 'KeyX'],
		attack: ['Mouse0', 'KeyJ', 'KeyZ'],
		interact: ['KeyE', 'KeyK', 'KeyC', 'Enter'],
		pause: ['Escape', 'KeyP'],
		cast: ['KeyQ', 'KeyV', 'Mouse1'],
		map: ['KeyM', 'Tab'],
	},
	gamepad: {
		moveUp: [12],
		moveDown: [13],
		moveLeft: [14],
		moveRight: [15],
		dash: [0, 7],
		attack: [2, 5],
		interact: [3, 1],
		pause: [9],
		cast: [4],
		map: [8],
	},
};

/** Left-stick deadzone. */
export const STICK_DEADZONE = 0.2;

import type { TouchControl } from '@art/glyphs';
import type { Action, Bindings } from '@core/input/bindings';
import type { InputDevice } from '@core/input/input';
import { labelFor } from './remap';

export interface ControlLine {
	/** Action id, or `move` for the four move actions together. */
	action: Action | 'move';
	/** Key or pad button names. Empty on touch, which has `control`. */
	keys: string[];
	/** On touch, the on-screen control that does it: the footer draws its glyph (#426). */
	control?: TouchControl;
}

/** The on-screen controls a touch footer lists, in the order of the other devices' lines. Cast is on screen only while the heir has a spell. */
const ON_SCREEN: readonly TouchControl[] = ['move', 'attack', 'dash', 'interact', 'cast', 'map', 'pause'];

/** The actions the pause footer lists, in play order. */
const LISTED: readonly Action[] = ['attack', 'dash', 'interact', 'cast', 'map', 'pause'];

/**
 * The pause footer's controls for one device (#211): the first one or two
 * inputs per action, from the live bindings so remaps show. Keyboard keeps
 * a mouse button beside the first key, since a click aims. Touch has no
 * bindings: it lists the controls on screen, Map and Pause among them (#425).
 */
export function controlLines(bindings: Bindings, device: InputDevice, hasSpell = false): ControlLine[] {
	if (device === 'touch') return ON_SCREEN.filter((control) => control !== 'cast' || hasSpell).map((control) => ({ action: control, keys: [], control }));
	const label = (code: string | number) => labelFor(device, code);
	const lines: ControlLine[] = [];
	if (device === 'gamepad') {
		lines.push({ action: 'move', keys: ['Left stick'] });
		for (const action of LISTED) lines.push({ action, keys: bindings.gamepad[action].slice(0, 1).map(label) });
		return lines;
	}
	const k = bindings.keyboard;
	const firstKey = (codes: string[]) => codes.find((c) => !c.startsWith('Mouse')) ?? codes[0];
	const move = [k.moveUp, k.moveLeft, k.moveDown, k.moveRight].map(firstKey);
	lines.push({ action: 'move', keys: move.filter((c): c is string => c !== undefined).map(label) });
	for (const action of LISTED) {
		const codes = k[action];
		const key = firstKey(codes);
		const mouse = codes.find((c) => c.startsWith('Mouse') && c !== key);
		lines.push({ action, keys: [key, mouse].filter((c): c is string => c !== undefined).map(label) });
	}
	return lines;
}

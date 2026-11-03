import type { Action, Bindings } from '@core/input/bindings';
import { labelFor, type Device } from './remap';

export interface ControlLine {
	/** Action id, or `move` for the four move actions together. */
	action: Action | 'move';
	keys: string[];
}

/** The actions the pause footer lists, in play order. */
const LISTED: readonly Action[] = ['attack', 'dash', 'interact', 'cast', 'map', 'pause'];

/**
 * The pause footer's controls for one device (#211): the first one or two
 * inputs per action, from the live bindings so remaps show. Keyboard keeps
 * a mouse button beside the first key, since a click aims.
 */
export function controlLines(bindings: Bindings, device: Device): ControlLine[] {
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

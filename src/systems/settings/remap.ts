import { ACTIONS, type Action, type Bindings } from '@core/input/bindings';

export type Device = keyof Bindings;
export type Code = string | number;

export type BindResult =
	| { ok: true; bindings: Bindings; movedFrom: Action | null }
	| { ok: false; reason: 'last-binding'; owner: Action };

/** Which action, if any, already uses `code` on `device`. */
export function ownerOf(bindings: Bindings, device: Device, code: Code): Action | null {
	for (const action of ACTIONS) {
		if ((bindings[device][action] as Code[]).includes(code)) return action;
	}
	return null;
}

/**
 * Bind `code` to `action`. An input belongs to one action at a time, so a code
 * already used elsewhere moves here, unless it is that action's only binding:
 * stealing it would leave the action unreachable.
 */
export function bind(bindings: Bindings, device: Device, action: Action, code: Code): BindResult {
	const owner = ownerOf(bindings, device, code);
	if (owner === action) return { ok: true, bindings, movedFrom: null };
	const next = structuredClone(bindings);
	const lists = next[device] as Record<Action, Code[]>;
	if (owner) {
		if (lists[owner].length <= 1) return { ok: false, reason: 'last-binding', owner };
		lists[owner] = lists[owner].filter((c) => c !== code);
	}
	lists[action] = [...lists[action], code];
	return { ok: true, bindings: next, movedFrom: owner };
}

/** Remove one binding. Refuses to remove an action's last one. */
export function unbind(bindings: Bindings, device: Device, action: Action, code: Code): Bindings | null {
	const list = bindings[device][action] as Code[];
	if (list.length <= 1 || !list.includes(code)) return null;
	const next = structuredClone(bindings);
	(next[device] as Record<Action, Code[]>)[action] = list.filter((c) => c !== code);
	return next;
}

/** True if no input is bound to two actions and every action has at least one input. */
export function isValid(bindings: Bindings): boolean {
	for (const device of ['keyboard', 'gamepad'] as const) {
		const seen = new Set<Code>();
		for (const action of ACTIONS) {
			const list = bindings[device][action] as Code[];
			if (list.length === 0) return false;
			for (const code of list) {
				if (seen.has(code)) return false;
				seen.add(code);
			}
		}
	}
	return true;
}

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const MOUSE_NAMES = ['Left click', 'Middle click', 'Right click'];

/** Human label for a binding: `KeyW` -> `W`, `Mouse0` -> `Left click`, pad 0 -> `A`. */
export function labelFor(device: Device, code: Code): string {
	if (device === 'gamepad') return PAD_NAMES[code as number] ?? `Button ${code}`;
	const c = String(code);
	const mouse = /^Mouse(\d)$/.exec(c);
	if (mouse) return MOUSE_NAMES[Number(mouse[1])] ?? `Mouse ${mouse[1]}`;
	if (c.startsWith('Key')) return c.slice(3);
	if (c.startsWith('Digit')) return c.slice(5);
	if (c.startsWith('Arrow')) return `${c.slice(5)} arrow`;
	if (c.startsWith('Numpad')) return `Num ${c.slice(6)}`;
	return c.replace(/(Left|Right)$/, ' $1').replace(/^Escape$/, 'Esc');
}

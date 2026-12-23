/** Menu commands a gamepad can send. Fixed buttons, independent of game bindings. */
export type PadCommand = 'up' | 'down' | 'left' | 'right' | 'activate' | 'back' | 'close' | 'prevTab' | 'nextTab' | 'map' | 'readOn' | 'readBack';

const BUTTONS: [number, PadCommand][] = [
	[12, 'up'],
	[13, 'down'],
	[14, 'left'],
	[15, 'right'],
	[0, 'activate'],
	[1, 'back'],
	[9, 'close'],
	[4, 'prevTab'],
	[5, 'nextTab'],
	[8, 'map'],
];

const REPEATABLE = new Set<PadCommand>(['up', 'down', 'left', 'right', 'readOn', 'readBack']);
const READS: readonly PadCommand[] = ['readOn', 'readBack'];
const STICK = 0.5;
const REPEAT_DELAY = 0.4;
const REPEAT_RATE = 0.1;
/** Reading steps a row of text at a time, so a held stick goes at a reader's pace (#530). */
const READ_RATE = 0.4;
/** One hitchy frame must not count as a long hold and fire a repeat. */
const MAX_DT = 0.1;

/**
 * Turns raw pad state into menu commands: one per press, with key-repeat for
 * directions (d-pad or left stick) so a slider can be held. The right stick up
 * and down reads a long line back and on.
 */
export class PadNavigator {
	private held = new Map<PadCommand, number>();

	/** Forget held state, so a button already down when the menu opens doesn't fire. */
	reset(buttons: readonly boolean[] = [], axes: readonly number[] = []): void {
		this.held.clear();
		for (const cmd of active(buttons, axes)) this.held.set(cmd, -Infinity);
	}

	/** A right stick held down reads no further until it is let go: the line under it has changed (#530). */
	restReads(): void {
		for (const cmd of READS) if (this.held.has(cmd)) this.held.set(cmd, -Infinity);
	}

	/** Held, but waiting to be let go before it sends again. */
	resting(cmd: PadCommand): boolean {
		return this.held.get(cmd) === -Infinity;
	}

	poll(buttons: readonly boolean[], axes: readonly number[], dt: number): PadCommand[] {
		const now = active(buttons, axes);
		const out: PadCommand[] = [];
		for (const cmd of [...this.held.keys()]) if (!now.has(cmd)) this.held.delete(cmd);
		for (const cmd of now) {
			const t = this.held.get(cmd);
			if (t === undefined) {
				this.held.set(cmd, 0);
				out.push(cmd);
			} else if (REPEATABLE.has(cmd) && t !== -Infinity) {
				const next = t + Math.min(dt, MAX_DT);
				const rate = READS.includes(cmd) ? READ_RATE : REPEAT_RATE;
				const before = Math.floor((t - REPEAT_DELAY) / rate);
				const after = Math.floor((next - REPEAT_DELAY) / rate);
				if (next >= REPEAT_DELAY && after > before) out.push(cmd);
				this.held.set(cmd, next);
			}
		}
		return out;
	}
}

/** The axes the menu reads. Off the standard mapping the fourth can be a trigger resting at -1, so only the left stick counts there. */
export function padAxes(pad: Pick<Gamepad, 'axes' | 'mapping'>): readonly number[] {
	return pad.mapping === 'standard' ? pad.axes : pad.axes.slice(0, 2);
}

function active(buttons: readonly boolean[], axes: readonly number[]): Set<PadCommand> {
	const set = new Set<PadCommand>();
	for (const [i, cmd] of BUTTONS) if (buttons[i]) set.add(cmd);
	const [x = 0, y = 0, , readY = 0] = axes;
	if (y < -STICK) set.add('up');
	if (y > STICK) set.add('down');
	if (x < -STICK) set.add('left');
	if (x > STICK) set.add('right');
	if (readY < -STICK) set.add('readBack');
	if (readY > STICK) set.add('readOn');
	return set;
}

export type ArrowCommand = 'up' | 'down' | 'left' | 'right';
/** What an arrow key is pressed on: `line` is the Map tab's room line, which scrolls. */
export type ArrowTarget = 'slider' | 'checkbox' | 'tab' | 'map' | 'line' | 'other';

const ARROWS: Record<string, ArrowCommand> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/**
 * The d-pad command an arrow key stands for, or null where the focused control handles the key itself (or the browser
 * does). By `key`, so the number pad's arrows count too.
 */
export function arrowCommand(key: string, on: ArrowTarget): ArrowCommand | null {
	const cmd = ARROWS[key];
	if (!cmd || on === 'map') return null;
	const sideways = cmd === 'left' || cmd === 'right';
	// A browser's slider takes up and down as more and less, so only left and right are left to it.
	if ((on === 'tab' || on === 'slider' || on === 'checkbox') && sideways) return null;
	if (on === 'line' && !sideways) return null;
	return cmd;
}

const PAGE_KEYS = ['PageUp', 'PageDown', 'Home', 'End'];

/**
 * What to do about a key a browser's slider would move by, beyond the plain arrows `arrowCommand` settles: `scroll` the
 * list, as the key does from any other control, or just `hold` the value. Null leaves the key alone.
 */
export function sliderKey(key: string, mods: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }): 'scroll' | 'hold' | null {
	const modified = mods.altKey || mods.ctrlKey || mods.metaKey;
	if (PAGE_KEYS.includes(key)) return modified || mods.shiftKey ? 'hold' : 'scroll';
	return key in ARROWS && modified ? 'hold' : null;
}
